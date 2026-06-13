import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useApiRequest } from '../../hooks';
import { missionsApi } from '../../api';
import type { MissionListDTO } from '../../types';
import { Spinner, ErrorMessage } from '../../components/common';
import './MissionsPage.css';

export function MissionsPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { data: missionList, loading, error, execute } = useApiRequest<MissionListDTO>();
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newMissionName, setNewMissionName] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    execute(() => missionsApi.getAll());
  }, [execute]);

  const handleDelete = async (e: React.MouseEvent, missionId: string) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm('Видалити цю місію?')) return;
    setDeletingId(missionId);
    try {
      await missionsApi.delete(missionId);
      execute(() => missionsApi.getAll());
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Помилка видалення');
    } finally {
      setDeletingId(null);
    }
  };

  const handleCreate = async () => {
    if (!newMissionName.trim()) {
      setCreateError('Введіть назву місії');
      return;
    }
    setCreating(true);
    setCreateError(null);
    try {
      const mission = await missionsApi.create({ name: newMissionName.trim() });
      setShowCreateModal(false);
      setNewMissionName('');
      navigate(`/missions/${mission.id}`);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Помилка створення');
    } finally {
      setCreating(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  return (
    <div className="missions-page">
      <div className="missions-header">
        <h1 className="missions-title">Місії</h1>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
          <button className="btn btn-primary" onClick={() => setShowCreateModal(true)}>
            + Нова місія
          </button>
          <button className="logout-btn" onClick={handleLogout}>
            Вийти
          </button>
        </div>
      </div>

      {loading && <Spinner />}
      {error && <ErrorMessage message={error} />}

      {missionList && (
        <div className="missions-grid">
          {missionList.missions.map(mission => (
            <a
              key={mission.id}
              className="mission-card"
              href={`/missions/${mission.id}`}
              onClick={e => { e.preventDefault(); navigate(`/missions/${mission.id}`); }}
            >
              <div className="mission-card-header">
                <div className="mission-card-name">{mission.name}</div>
                <button
                  className="mission-card-delete"
                  onClick={(e) => handleDelete(e, mission.id)}
                  disabled={deletingId === mission.id}
                  title="Видалити місію"
                >
                  {deletingId === mission.id ? '…' : '×'}
                </button>
              </div>
              <span className={`mission-card-status ${mission.status}`}>
                {mission.status === 'draft' ? 'Чернетка' : 'Розраховано'}
              </span>
            </a>
          ))}
        </div>
      )}

      {missionList && missionList.missions.length === 0 && (
        <p style={{ color: 'var(--color-text-secondary)', textAlign: 'center', marginTop: '3rem' }}>
          Місій поки немає. Створіть першу!
        </p>
      )}

      {showCreateModal && (
        <div className="create-mission-modal" onClick={() => setShowCreateModal(false)}>
          <div className="create-mission-form" onClick={e => e.stopPropagation()}>
            <h2>Нова місія</h2>
            <div className="form-group">
              <label className="form-label" htmlFor="mission-name">Назва місії</label>
              <input
                id="mission-name"
                className="input-field"
                type="text"
                value={newMissionName}
                onChange={e => setNewMissionName(e.target.value)}
                placeholder="Введіть назву"
                autoFocus
                onKeyDown={e => { if (e.key === 'Enter') handleCreate(); }}
              />
            </div>
            {createError && <ErrorMessage message={createError} />}
            <div className="create-mission-actions">
              <button className="btn btn-secondary" onClick={() => setShowCreateModal(false)}>
                Скасувати
              </button>
              {creating ? <Spinner /> : (
                <button className="btn btn-primary" onClick={handleCreate}>
                  Створити
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


