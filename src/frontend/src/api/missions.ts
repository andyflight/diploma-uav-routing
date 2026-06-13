import { api } from './client';
import { DEMO_MODE, demoApi } from './demo';
import type {
  MissionDTO,
  MissionListDTO,
  CreateMissionDTO,
  UpdateMissionDTO,
} from '../types';

export const missionsApi = {
  async getAll(): Promise<MissionListDTO> {
    if (DEMO_MODE) return demoApi.missions.getAll();
    return api.request<MissionListDTO>('/missions');
  },

  async getById(id: string): Promise<MissionDTO> {
    if (DEMO_MODE) return demoApi.missions.getById(id);
    return api.request<MissionDTO>(`/missions/${id}`);
  },

  async create(data: CreateMissionDTO): Promise<MissionDTO> {
    if (DEMO_MODE) return demoApi.missions.create(data);
    return api.request<MissionDTO>('/missions', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async update(id: string, data: UpdateMissionDTO): Promise<MissionDTO> {
    if (DEMO_MODE) return demoApi.missions.update(id, data);
    return api.request<MissionDTO>(`/missions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  },

  async delete(id: string): Promise<void> {
    if (DEMO_MODE) return demoApi.missions.delete(id);
    await api.request(`/missions/${id}`, { method: 'DELETE' });
  },

  async calculateRoute(id: string): Promise<MissionDTO> {
    if (DEMO_MODE) return demoApi.missions.calculateRoute(id);
    return api.request<MissionDTO>(`/missions/${id}/calculate-route`, {
      method: 'POST',
    });
  },

  async exportRoute(id: string, missionName: string): Promise<void> {
    if (DEMO_MODE) return demoApi.missions.exportRoute(id, missionName);
    const filename = `${missionName}_route.json`;
    return api.downloadFile(`/missions/${id}/export-route`, filename);
  },

  async exportWaypoints(id: string, missionName: string): Promise<void> {
    if (DEMO_MODE) return demoApi.missions.exportWaypoints(id, missionName);
    const filename = `${missionName}_waypoints.json`;
    return api.downloadFile(`/missions/${id}/export-waypoints`, filename);
  },
};

