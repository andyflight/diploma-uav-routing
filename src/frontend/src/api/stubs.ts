import type {
  MissionDTO,
  MissionListDTO,
  MissionSummaryDTO,
  AuthResponseDTO,
} from '../types';

// Stub data for demo mode (before backend is ready)

export const stubAuthResponse: AuthResponseDTO = {
  token: 'stub-token-12345',
  refreshToken: 'stub-refresh-token-67890',
};

export const stubMissionList: MissionListDTO = {
  missions: [
    { id: 'mission-1', name: 'Розвідка передмістя', status: 'calculated' },
    { id: 'mission-2', name: 'Обстеження промзони', status: 'draft' },
    { id: 'mission-3', name: 'Тестова місія', status: 'draft' },
  ] as MissionSummaryDTO[],
};

export const stubMissionDraft: MissionDTO = {
  id: 'mission-2',
  name: 'Обстеження промзони',
  status: 'draft',
  startBase: { latitude: 50.1400, longitude: 24.5900 },
  endBase: { latitude: 50.2400, longitude: 24.7500 },
  objects: [
    { id: 'obj-1', number: 1, coordinates: { latitude: 50.1600, longitude: 24.6200 } },
    { id: 'obj-2', number: 2, coordinates: { latitude: 50.1800, longitude: 24.6500 } },
    { id: 'obj-3', number: 3, coordinates: { latitude: 50.2000, longitude: 24.6800 } },
    { id: 'obj-4', number: 4, coordinates: { latitude: 50.2100, longitude: 24.7100 } },
    { id: 'obj-5', number: 5, coordinates: { latitude: 50.1900, longitude: 24.7300 } },
  ],
  route: null,
  parameters: { discoveryRadius: 300, maxDistance: 25000 },
  created_at: '2026-05-14T10:00:00Z',
  updated_at: '2026-05-14T10:30:00Z',
};

export const stubMissionCalculated: MissionDTO = {
  id: 'mission-1',
  name: 'Розвідка передмістя',
  status: 'calculated',
  startBase: { latitude: 50.1400, longitude: 24.5900 },
  endBase: { latitude: 50.2400, longitude: 24.7500 },
  objects: [
    { id: 'obj-1', number: 1, coordinates: { latitude: 50.1600, longitude: 24.6200 } },
    { id: 'obj-2', number: 2, coordinates: { latitude: 50.1800, longitude: 24.6500 } },
    { id: 'obj-3', number: 3, coordinates: { latitude: 50.2000, longitude: 24.6800 } },
    { id: 'obj-4', number: 4, coordinates: { latitude: 50.2100, longitude: 24.7100 } },
    { id: 'obj-5', number: 5, coordinates: { latitude: 50.1900, longitude: 24.7300 } },
  ],
  route: {
    waypoints: [
      { id: 'wp-0', order: 0, coordinates: { latitude: 50.1400, longitude: 24.5900 } },
      { id: 'wp-1', order: 1, coordinates: { latitude: 50.1620, longitude: 24.6180 } },
      { id: 'wp-2', order: 2, coordinates: { latitude: 50.1830, longitude: 24.6520 } },
      { id: 'wp-3', order: 3, coordinates: { latitude: 50.2020, longitude: 24.6830 } },
      { id: 'wp-4', order: 4, coordinates: { latitude: 50.2080, longitude: 24.7130 } },
      { id: 'wp-5', order: 5, coordinates: { latitude: 50.2400, longitude: 24.7500 } },
    ],
    stats: {
      totalDistance: 19450.5,
      coverage: 80.00,
      discoveredObjects: ['obj-1', 'obj-2', 'obj-3', 'obj-4'],
      undiscoveredObjects: ['obj-5'],
    },
  },
  parameters: { discoveryRadius: 300, maxDistance: 25000 },
  created_at: '2026-05-13T08:00:00Z',
  updated_at: '2026-05-13T15:45:00Z',
};


