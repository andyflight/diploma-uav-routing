import { useState, useEffect } from 'react';
import type { MissionDTO, Coordinates, MissionObjectDTO } from '../../types';
import { formatCoordinates, formatLat, formatLon, parseCoordDisplay, isValidCoordinates, roundCoordinates } from '../../utils/validation';
import { MAP_BOUNDS, MAX_OBJECTS, MAP_RENDERER } from '../../constants';
import { WarningMessage } from '../../components/common';
import './Sidebar.css';

interface SidebarProps {
  mission: MissionDTO;
  onUpdateParameters: (discoveryRadius: number, maxDistance: number) => void;
  onUpdateStartBase: (coords: Coordinates) => void;
  onUpdateEndBase: (coords: Coordinates) => void;
  onAddObject: (coords: Coordinates) => void;
  onDeleteObject: (objectId: string) => void;
  onEditObject: (objectId: string, coords: Coordinates) => void;
  editingObjectId: string | null;
  onSetEditingObjectId: (id: string | null) => void;
}

export function Sidebar({
  mission,
  onUpdateParameters,
  onUpdateStartBase,
  onUpdateEndBase,
  onAddObject,
  onDeleteObject,
  onEditObject,
  editingObjectId,
  onSetEditingObjectId,
}: SidebarProps) {
  const [warning, setWarning] = useState<string | null>(null);

  // Parameters form state
  const [radius, setRadius] = useState(mission.parameters?.discoveryRadius?.toString() ?? '');
  const [maxDist, setMaxDist] = useState(mission.parameters?.maxDistance?.toString() ?? '');

  // Base form state
  const [startLat, setStartLat] = useState(mission.startBase != null ? formatLat(mission.startBase.latitude) : '');
  const [startLon, setStartLon] = useState(mission.startBase != null ? formatLon(mission.startBase.longitude) : '');
  const [endLat, setEndLat] = useState(mission.endBase != null ? formatLat(mission.endBase.latitude) : '');
  const [endLon, setEndLon] = useState(mission.endBase != null ? formatLon(mission.endBase.longitude) : '');

  // Add object form
  const [newObjLat, setNewObjLat] = useState('');
  const [newObjLon, setNewObjLon] = useState('');

  // Editing object form
  const [editLat, setEditLat] = useState('');
  const [editLon, setEditLon] = useState('');

  const discoveredIds = mission.route?.stats.discoveredObjects ?? [];

  // Sync base coordinates when mission changes from outside (e.g. map right-click → set base)
  useEffect(() => {
    setStartLat(mission.startBase != null ? formatLat(mission.startBase.latitude) : '');
    setStartLon(mission.startBase != null ? formatLon(mission.startBase.longitude) : '');
  }, [mission.startBase?.latitude, mission.startBase?.longitude]);

  useEffect(() => {
    setEndLat(mission.endBase != null ? formatLat(mission.endBase.latitude) : '');
    setEndLon(mission.endBase != null ? formatLon(mission.endBase.longitude) : '');
  }, [mission.endBase?.latitude, mission.endBase?.longitude]);

  // Sync parameters when mission changes from outside
  useEffect(() => {
    setRadius(mission.parameters?.discoveryRadius?.toString() ?? '');
  }, [mission.parameters?.discoveryRadius]);

  useEffect(() => {
    setMaxDist(mission.parameters?.maxDistance?.toString() ?? '');
  }, [mission.parameters?.maxDistance]);

  // When editingObjectId changes from outside (e.g. map right-click → "Редагувати")
  useEffect(() => {
    if (editingObjectId) {
      const obj = mission.objects.find(o => o.id === editingObjectId);
      if (obj) {
        setEditLat(obj.coordinates.latitude.toString());
        setEditLon(obj.coordinates.longitude.toString());
      }
    }
  }, [editingObjectId, mission.objects]);

  const handleNumberCoordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'e' || e.key === 'E' || e.key === '+') e.preventDefault();
  };

  const handleTextCoordKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const nav = ['Backspace', 'Delete', 'ArrowLeft', 'ArrowRight', 'Tab', 'Home', 'End'];
    if (!nav.includes(e.key) && !/^[\d.\-]$/.test(e.key) && !e.ctrlKey && !e.metaKey)
      e.preventDefault();
  };

  const handleBaseCoordFocus = (setter: (v: string) => void, currentValue: string) => {
    const num = parseCoordDisplay(currentValue);
    if (!isNaN(num)) setter(String(num));
  };

  const handleParamsBlur = () => {
    const r = parseFloat(radius);
    const d = parseFloat(maxDist);
    if (isNaN(r) || r <= 0 || isNaN(d) || d <= 0) return;
    onUpdateParameters(r, d);
  };

  const handleBaseBlur = (base: 'start' | 'end') => {
    const lat = parseCoordDisplay(base === 'start' ? startLat : endLat);
    const lon = parseCoordDisplay(base === 'start' ? startLon : endLon);
    if (isNaN(lat) || isNaN(lon)) return;
    const coords = roundCoordinates({ latitude: lat, longitude: lon });
    if (MAP_RENDERER === 'static' && !isValidCoordinates(coords)) {
      setWarning(`Координати поза межами мапи (${MAP_BOUNDS.minLat}–${MAP_BOUNDS.maxLat}° N, ${MAP_BOUNDS.minLon}–${MAP_BOUNDS.maxLon}° E)`);
      return;
    }
    setWarning(null);
    if (base === 'start') {
      onUpdateStartBase(coords);
      setStartLat(formatLat(coords.latitude));
      setStartLon(formatLon(coords.longitude));
    } else {
      onUpdateEndBase(coords);
      setEndLat(formatLat(coords.latitude));
      setEndLon(formatLon(coords.longitude));
    }
  };

  const handleAddObject = () => {
    if (mission.objects.length >= MAX_OBJECTS) {
      setWarning(`Максимальна кількість об'єктів: ${MAX_OBJECTS}`);
      return;
    }
    const lat = parseFloat(newObjLat);
    const lon = parseFloat(newObjLon);
    if (isNaN(lat) || isNaN(lon)) {
      setWarning('Введіть координати об\'єкта');
      return;
    }
    const coords = roundCoordinates({ latitude: lat, longitude: lon });
    if (MAP_RENDERER === 'static' && !isValidCoordinates(coords)) {
      setWarning('Координати поза межами мапи');
      return;
    }
    setWarning(null);
    onAddObject(coords);
    setNewObjLat('');
    setNewObjLon('');
  };

  const startEditObject = (obj: MissionObjectDTO) => {
    onSetEditingObjectId(obj.id);
    setEditLat(obj.coordinates.latitude.toString());
    setEditLon(obj.coordinates.longitude.toString());
  };

  const handleSaveEdit = () => {
    if (!editingObjectId) return;
    const lat = parseFloat(editLat);
    const lon = parseFloat(editLon);
    if (isNaN(lat) || isNaN(lon)) return;
    const coords = roundCoordinates({ latitude: lat, longitude: lon });
    if (MAP_RENDERER === 'static' && !isValidCoordinates(coords)) {
      setWarning('Координати поза межами мапи');
      return;
    }
    setWarning(null);
    onEditObject(editingObjectId, coords);
    onSetEditingObjectId(null);
  };

  return (
    <div className="sidebar-panel">
      {/* Parameters section */}
      <div className="sidebar-section">
        <div className="sidebar-section-title">Параметри БПЛА</div>
        <div className="param-row">
          <div className="form-group">
            <label className="form-label">Радіус розпізнавання (м)</label>
            <input
              className="input-field"
              type="number"
              value={radius}
              onChange={e => setRadius(e.target.value)}
              onBlur={handleParamsBlur}
              placeholder="напр. 300"
              min="0"
            />
          </div>
          <div className="form-group">
            <label className="form-label">Макс. дальність (м)</label>
            <input
              className="input-field"
              type="number"
              value={maxDist}
              onChange={e => setMaxDist(e.target.value)}
              onBlur={handleParamsBlur}
              placeholder="напр. 25000"
              min="0"
            />
          </div>
        </div>
      </div>

      {/* Bases section */}
      <div className="sidebar-section">
        <div className="sidebar-section-title">Бази</div>
        <div className="form-group">
          <label className="form-label">База А (старт)</label>
          <div className="base-input-group">
            <input
              className="input-field"
              type="text"
              value={startLat}
              onChange={e => setStartLat(e.target.value.replace(',', '.'))}
              onFocus={() => handleBaseCoordFocus(setStartLat, startLat)}
              onBlur={() => handleBaseBlur('start')}
              onKeyDown={handleTextCoordKeyDown}
              placeholder="Широта"
            />
            <input
              className="input-field"
              type="text"
              value={startLon}
              onChange={e => setStartLon(e.target.value.replace(',', '.'))}
              onFocus={() => handleBaseCoordFocus(setStartLon, startLon)}
              onBlur={() => handleBaseBlur('start')}
              onKeyDown={handleTextCoordKeyDown}
              placeholder="Довгота"
            />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">База Б (фініш)</label>
          <div className="base-input-group">
            <input
              className="input-field"
              type="text"
              value={endLat}
              onChange={e => setEndLat(e.target.value.replace(',', '.'))}
              onFocus={() => handleBaseCoordFocus(setEndLat, endLat)}
              onBlur={() => handleBaseBlur('end')}
              onKeyDown={handleTextCoordKeyDown}
              placeholder="Широта"
            />
            <input
              className="input-field"
              type="text"
              value={endLon}
              onChange={e => setEndLon(e.target.value.replace(',', '.'))}
              onFocus={() => handleBaseCoordFocus(setEndLon, endLon)}
              onBlur={() => handleBaseBlur('end')}
              onKeyDown={handleTextCoordKeyDown}
              placeholder="Довгота"
            />
          </div>
        </div>
      </div>

      {/* Stats section (only when route is calculated) */}
      {mission.route && (
        <div className="sidebar-section">
          <div className="sidebar-section-title">Результати маршруту</div>
          <div className="stats-grid">
            <div className="stat-item">
              <span className="stat-label">Відстань</span>
              <span className="stat-value">{(mission.route.stats.totalDistance / 1000).toFixed(2)} км</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Покриття</span>
              <span className="stat-value">{mission.route.stats.coverage.toFixed(1)}%</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Обстежено</span>
              <span className="stat-value">{mission.route.stats.discoveredObjects.length} / {mission.objects.length}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Точок маршруту</span>
              <span className="stat-value">{mission.route.waypoints.length}</span>
            </div>
          </div>
        </div>
      )}

      {/* Objects section */}
      <div className="sidebar-section">
        <div className="sidebar-section-title">
          Об'єкти ({mission.objects.length})
        </div>

        {/* Add object form */}
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ flex: 1 }}>
            <input
              className="input-field"
              type="number"
              step="0.00001"
              value={newObjLat}
              onChange={e => setNewObjLat(e.target.value)}
              onKeyDown={handleNumberCoordKeyDown}
              placeholder="Широта"
            />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <input
              className="input-field"
              type="number"
              step="0.00001"
              value={newObjLon}
              onChange={e => setNewObjLon(e.target.value)}
              onKeyDown={handleNumberCoordKeyDown}
              placeholder="Довгота"
            />
          </div>
          <button className="btn btn-primary" onClick={handleAddObject} style={{ whiteSpace: 'nowrap' }}>
            +
          </button>
        </div>

        {/* Objects list */}
        <div className="objects-list">
          {mission.objects.map(obj => {
            const isDiscovered = discoveredIds.includes(obj.id);
            const hasRoute = mission.route !== null;
            const itemClass = hasRoute
              ? isDiscovered ? 'object-item discovered' : 'object-item undiscovered'
              : 'object-item';

            if (editingObjectId === obj.id) {
              return (
                <div key={obj.id} className="object-item editing" style={{ flexDirection: 'column', gap: '0.4rem' }}>
                  <div style={{ display: 'flex', gap: '0.4rem', width: '100%' }}>
                    <input className="input-field" type="number" step="0.00001" value={editLat} onChange={e => setEditLat(e.target.value)} onKeyDown={handleNumberCoordKeyDown} placeholder="Широта" />
                    <input className="input-field" type="number" step="0.00001" value={editLon} onChange={e => setEditLon(e.target.value)} onKeyDown={handleNumberCoordKeyDown} placeholder="Довгота" />
                  </div>
                  <div style={{ display: 'flex', gap: '0.4rem' }}>
                    <button className="btn btn-primary" onClick={handleSaveEdit} style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}>Зберегти</button>
                    <button className="btn btn-secondary" onClick={() => onSetEditingObjectId(null)} style={{ fontSize: '0.75rem', padding: '0.25rem 0.5rem' }}>Скасувати</button>
                  </div>
                </div>
              );
            }

            return (
              <div key={obj.id} className={itemClass}>
                <span className="object-item-number">{obj.number}</span>
                <span className="object-item-coords">{formatCoordinates(obj.coordinates)}</span>
                <div className="object-item-actions">
                  <button onClick={() => startEditObject(obj)} title="Редагувати">✎</button>
                  <button className="danger" onClick={() => onDeleteObject(obj.id)} title="Видалити">×</button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {warning && <WarningMessage message={warning} />}
    </div>
  );
}


