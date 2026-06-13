import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { toPng } from 'html-to-image';
import { missionsApi } from '../../api';
import type { MissionDTO, Coordinates, UpdateMissionDTO, MissionImportJSON } from '../../types';
import { useApiRequest, useUndoRedo } from '../../hooks';
import { canCalculateRoute } from '../../utils/validation';
import { MAP_RENDERER } from '../../constants';
import { Spinner, ErrorMessage, WarningMessage } from '../../components/common';
import { MissionMap } from '../../components/MissionMap/MissionMap';
import { LeafletMap } from '../../components/MissionMap/LeafletMap';
import { Sidebar } from '../../components/Sidebar/Sidebar';
import './MissionDetailsPage.css';

export function MissionDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: initialMission, loading, error, execute } = useApiRequest<MissionDTO>();
  const [mission, setMission] = useState<MissionDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionWarning, setActionWarning] = useState<string | null>(null);
  const [editingObjectId, setEditingObjectId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const { canUndo, canRedo, pushState, undo, redo } = useUndoRedo();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const exportDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (id) {
      execute(() => missionsApi.getById(id));
    }
  }, [id, execute]);

  useEffect(() => {
    if (initialMission) {
      setMission(initialMission);
      pushState(initialMission);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMission]);

  // Hotkeys for undo/redo
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  });

  // Close export dropdown when clicking outside
  useEffect(() => {
    if (!exportMenuOpen) return;
    const handler = (e: MouseEvent) => {
      if (exportDropdownRef.current && !exportDropdownRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [exportMenuOpen]);

  const handleUndo = () => {
    const prev = undo();
    if (prev) {
      setMission(prev);
      // Send PUT with the restored state
      persistMission(prev);
    }
  };

  const handleRedo = () => {
    const next = redo();
    if (next) {
      setMission(next);
      persistMission(next);
    }
  };

  const buildUpdateDTO = (m: MissionDTO): UpdateMissionDTO => ({
    name: m.name,
    startBase: m.startBase,
    endBase: m.endBase,
    objects: m.objects.map(obj => ({
      number: obj.number,
      coordinates: obj.coordinates,
    })),
    parameters: m.parameters,
  });

  const persistMission = async (m: MissionDTO) => {
    if (!id) return;
    setSaving(true);
    setActionError(null);
    try {
      const updated = await missionsApi.update(id, buildUpdateDTO(m));
      setMission(updated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Помилка збереження');
    } finally {
      setSaving(false);
    }
  };

  const updateAndPersist = useCallback(async (updater: (m: MissionDTO) => MissionDTO) => {
    if (!mission || !id) return;
    const updated = updater(mission);
    setMission(updated);
    pushState(updated);

    setSaving(true);
    setActionError(null);
    try {
      const response = await missionsApi.update(id, buildUpdateDTO(updated));
      setMission(response);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Помилка збереження');
    } finally {
      setSaving(false);
    }
  }, [mission, id, pushState]);

  const handleUpdateParameters = useCallback((discoveryRadius: number, maxDistance: number) => {
    updateAndPersist(m => ({
      ...m,
      parameters: { discoveryRadius, maxDistance },
    }));
  }, [updateAndPersist]);

  const handleUpdateStartBase = useCallback((coords: Coordinates) => {
    updateAndPersist(m => ({ ...m, startBase: coords }));
  }, [updateAndPersist]);

  const handleUpdateEndBase = useCallback((coords: Coordinates) => {
    updateAndPersist(m => ({ ...m, endBase: coords }));
  }, [updateAndPersist]);

  const handleAddObject = useCallback((coords: Coordinates) => {
    updateAndPersist(m => {
      const maxNumber = m.objects.reduce((max, obj) => Math.max(max, obj.number), 0);
      return {
        ...m,
        objects: [
          ...m.objects,
          {
            id: `temp-${Date.now()}`,
            number: maxNumber + 1,
            coordinates: coords,
          },
        ],
      };
    });
  }, [updateAndPersist]);

  const handleDeleteObject = useCallback((objectId: string) => {
    updateAndPersist(m => ({
      ...m,
      objects: m.objects.filter(obj => obj.id !== objectId),
    }));
  }, [updateAndPersist]);

  const handleEditObject = useCallback((objectId: string, coords: Coordinates) => {
    updateAndPersist(m => ({
      ...m,
      objects: m.objects.map(obj =>
        obj.id === objectId ? { ...obj, coordinates: coords } : obj
      ),
    }));
  }, [updateAndPersist]);

  const handleEditObjectFromMap = useCallback((objectId: string) => {
    setEditingObjectId(objectId);
  }, []);

  const handleMoveBase = useCallback((base: 'start' | 'end', coords: Coordinates) => {
    if (base === 'start') handleUpdateStartBase(coords);
    else handleUpdateEndBase(coords);
  }, [handleUpdateStartBase, handleUpdateEndBase]);

  const handleDeleteBase = useCallback((base: 'start' | 'end') => {
    updateAndPersist(m => ({
      ...m,
      ...(base === 'start' ? { startBase: null } : { endBase: null }),
    }));
  }, [updateAndPersist]);

  const handleCalculateRoute = async () => {
    if (!mission || !id) return;
    setActionWarning(null);

    const validation = canCalculateRoute(
      mission.startBase,
      mission.endBase,
      mission.objects.length,
      mission.parameters?.discoveryRadius ?? null,
      mission.parameters?.maxDistance ?? null,
    );

    if (!validation.valid) {
      setActionWarning(validation.message);
      return;
    }

    setSaving(true);
    setActionError(null);
    try {
      const calculated = await missionsApi.calculateRoute(id);
      setMission(calculated);
      pushState(calculated);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Помилка розрахунку маршруту');
    } finally {
      setSaving(false);
    }
  };

  const handleExportWaypoints = async () => {
    if (!mission || !id) return;
    try {
      await missionsApi.exportWaypoints(id, mission.name);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Помилка експорту маршрутних точок');
    }
    setExportMenuOpen(false);
  };

  const handleExportImage = async () => {
    setExportMenuOpen(false);
    if (!mission) return;

    // Find the leaflet map container (the actual .leaflet-container element)
    const mapEl = document.querySelector('.leaflet-map-wrapper .leaflet-container') as HTMLElement | null;
    if (!mapEl) {
      setActionError('Не вдалося знайти карту для експорту');
      return;
    }

    try {
      // Hide Leaflet controls temporarily so they don't appear in the export
      const controls = mapEl.querySelectorAll('.leaflet-control-container') as NodeListOf<HTMLElement>;
      controls.forEach(c => c.style.display = 'none');

      // Also hide the custom fit button and coords display
      const wrapper = mapEl.closest('.leaflet-map-wrapper') as HTMLElement | null;
      const fitBtn = wrapper?.querySelector('.leaflet-fit-button') as HTMLElement | null;
      const coordsDisplay = wrapper?.querySelector('.leaflet-map-coords') as HTMLElement | null;
      const ctxMenu = wrapper?.querySelector('.leaflet-map-context-menu') as HTMLElement | null;
      if (fitBtn) fitBtn.style.display = 'none';
      if (coordsDisplay) coordsDisplay.style.display = 'none';
      if (ctxMenu) ctxMenu.style.display = 'none';

      const dataUrl = await toPng(mapEl, {
        pixelRatio: 2,
        cacheBust: true,
        // Filter out attribution control
        filter: (node: HTMLElement) => {
          if (node.classList?.contains('leaflet-control-attribution')) return false;
          return true;
        },
      });

      // Restore controls
      controls.forEach(c => c.style.display = '');
      if (fitBtn) fitBtn.style.display = '';
      if (coordsDisplay) coordsDisplay.style.display = '';
      if (ctxMenu) ctxMenu.style.display = '';

      // Download the image
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${mission.name}_map.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      // Restore controls on error
      const controls = mapEl.querySelectorAll('.leaflet-control-container') as NodeListOf<HTMLElement>;
      controls.forEach(c => c.style.display = '');
      const wrapper = mapEl.closest('.leaflet-map-wrapper') as HTMLElement | null;
      const fitBtn = wrapper?.querySelector('.leaflet-fit-button') as HTMLElement | null;
      const coordsDisplay = wrapper?.querySelector('.leaflet-map-coords') as HTMLElement | null;
      if (fitBtn) fitBtn.style.display = '';
      if (coordsDisplay) coordsDisplay.style.display = '';

      setActionError(err instanceof Error ? err.message : 'Помилка експорту зображення');
    }
  };

  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result as string) as MissionImportJSON;

        // Validate
        if (!data || typeof data !== 'object') {
          setActionError('Невірний формат JSON');
          return;
        }

        updateAndPersist(m => {
          const updated = { ...m };

          updated.startBase = (data.startBase && typeof data.startBase.lat === 'number' && typeof data.startBase.lon === 'number')
            ? { latitude: data.startBase.lat, longitude: data.startBase.lon }
            : null;

          updated.endBase = (data.endBase && typeof data.endBase.lat === 'number' && typeof data.endBase.lon === 'number')
            ? { latitude: data.endBase.lat, longitude: data.endBase.lon }
            : null;

          updated.objects = Array.isArray(data.objects)
            ? data.objects
                .filter(o => typeof o.lat === 'number' && typeof o.lon === 'number')
                .map((o, i) => ({
                  id: `import-${Date.now()}-${i}`,
                  number: i + 1,
                  coordinates: { latitude: o.lat, longitude: o.lon },
                }))
            : [];

          updated.parameters = (typeof data.discoveryRadius === 'number' || typeof data.maxDistance === 'number')
            ? {
                discoveryRadius: data.discoveryRadius ?? 0,
                maxDistance: data.maxDistance ?? 0,
              }
            : null;

          return updated;
        });
      } catch {
        setActionError('Помилка читання JSON файлу');
      }

      // Reset file input so same file can be imported again
      e.target.value = '';
    };
    reader.readAsText(file);
  };

  if (loading) return <Spinner />;
  if (error) return <div style={{ padding: '2rem' }}><ErrorMessage message={error} /></div>;
  if (!mission) return null;

  return (
    <div className="mission-details-page">
      {/* Header */}
      <div className="mission-details-header">
        <div className="mission-details-header-left">
          <button className="mission-details-back" onClick={() => navigate('/missions')} title="Назад">
            ←
          </button>
          <span className="mission-details-name">{mission.name}</span>
          <span className={`mission-details-status ${mission.status}`}>
            {mission.status === 'draft' ? 'Чернетка' : 'Розраховано'}
          </span>
        </div>

        <div className="mission-details-header-actions">
          <div className="undo-redo-display">
            <button onClick={handleUndo} disabled={!canUndo} title="Скасувати (Ctrl+Z)">↩</button>
            <button onClick={handleRedo} disabled={!canRedo} title="Повторити (Ctrl+Shift+Z)">↪</button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            style={{ display: 'none' }}
            onChange={handleImportJSON}
          />
          <button
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            Імпорт
          </button>

          <button
            className="btn btn-primary"
            onClick={handleCalculateRoute}
            disabled={saving}
          >
            Розрахувати маршрут
          </button>

          {mission.route && (
            <div className="export-dropdown-wrapper" ref={exportDropdownRef}>
              <button
                className="btn btn-secondary"
                onClick={() => setExportMenuOpen(prev => !prev)}
              >
                Експорт ▾
              </button>
              {exportMenuOpen && (
                <div className="export-dropdown-menu">
                  <button onClick={handleExportWaypoints}>Експорт маршрутних точок</button>
                  <button onClick={handleExportImage}>Експорт зображення</button>
                </div>
              )}
            </div>
          )}

          {saving && <span style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)' }}>Збереження...</span>}
        </div>
      </div>

      {/* Warnings/Errors */}
      {actionError && (
        <div style={{ padding: '0.5rem 1.25rem' }}>
          <ErrorMessage message={actionError} />
        </div>
      )}
      {actionWarning && (
        <div style={{ padding: '0.5rem 1.25rem' }}>
          <WarningMessage message={actionWarning} />
        </div>
      )}

      {/* Content */}
      <div className="mission-details-content">
        <div className="mission-details-map-area">
          {MAP_RENDERER === 'leaflet' ? (
            <LeafletMap
              mission={mission}
              onAddObject={handleAddObject}
              onDeleteObject={handleDeleteObject}
              onEditObject={handleEditObjectFromMap}
              onMoveBase={handleMoveBase}
              onDeleteBase={handleDeleteBase}
              editingObjectId={editingObjectId}
            />
          ) : (
            <MissionMap
              mission={mission}
              onAddObject={handleAddObject}
              onDeleteObject={handleDeleteObject}
              onEditObject={handleEditObjectFromMap}
              onMoveBase={handleMoveBase}
              onDeleteBase={handleDeleteBase}
              editingObjectId={editingObjectId}
            />
          )}
        </div>

        <div className="mission-details-sidebar">
          <Sidebar
            mission={mission}
            onUpdateParameters={handleUpdateParameters}
            onUpdateStartBase={handleUpdateStartBase}
            onUpdateEndBase={handleUpdateEndBase}
            onAddObject={handleAddObject}
            onDeleteObject={handleDeleteObject}
            onEditObject={handleEditObject}
            editingObjectId={editingObjectId}
            onSetEditingObjectId={setEditingObjectId}
          />
        </div>
      </div>
    </div>
  );
}



