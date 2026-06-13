import type {
  MissionDTO,
  MissionListDTO,
  CreateMissionDTO,
  UpdateMissionDTO,
  AuthResponseDTO,
  MissionObjectDTO,
  RouteDTO,
} from '../types';

/**
 * Demo mode flag. Set to true to use stub data instead of real backend.
 * When backend is ready, set this to false.
 */
export const DEMO_MODE = false;

// Simulated network delay (ms)
const DELAY = 300;

function delay<T>(data: T): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(data), DELAY));
}

function generateId(): string {
  return Math.random().toString(36).substring(2, 10);
}

// In-memory storage for demo mode
let demoMissions: MissionDTO[] = [
  {
    id: 'mission-1',
    name: 'Розвідка передмістя',
    status: 'calculated',
    startBase: { latitude: 50.14000, longitude: 24.59000 },
    endBase: { latitude: 50.24000, longitude: 24.75000 },
    objects: [
      { id: 'obj-1', number: 1, coordinates: { latitude: 50.16000, longitude: 24.62000 } },
      { id: 'obj-2', number: 2, coordinates: { latitude: 50.18000, longitude: 24.65000 } },
      { id: 'obj-3', number: 3, coordinates: { latitude: 50.20000, longitude: 24.68000 } },
      { id: 'obj-4', number: 4, coordinates: { latitude: 50.21000, longitude: 24.71000 } },
      { id: 'obj-5', number: 5, coordinates: { latitude: 50.19000, longitude: 24.73000 } },
    ],
    route: {
      waypoints: [
        { id: 'wp-0', order: 0, coordinates: { latitude: 50.14000, longitude: 24.59000 } },
        { id: 'wp-1', order: 1, coordinates: { latitude: 50.15800, longitude: 24.61800 } },
        { id: 'wp-2', order: 2, coordinates: { latitude: 50.18200, longitude: 24.64800 } },
        { id: 'wp-3', order: 3, coordinates: { latitude: 50.20200, longitude: 24.67800 } },
        { id: 'wp-4', order: 4, coordinates: { latitude: 50.21200, longitude: 24.70800 } },
        { id: 'wp-5', order: 5, coordinates: { latitude: 50.24000, longitude: 24.75000 } },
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
  },
  {
    id: 'mission-2',
    name: 'Обстеження промзони',
    status: 'draft',
    startBase: { latitude: 50.15000, longitude: 24.60000 },
    endBase: { latitude: 50.23000, longitude: 24.74000 },
    objects: [
      { id: 'obj-6', number: 1, coordinates: { latitude: 50.17000, longitude: 24.63000 } },
      { id: 'obj-7', number: 2, coordinates: { latitude: 50.18500, longitude: 24.66000 } },
      { id: 'obj-8', number: 3, coordinates: { latitude: 50.20500, longitude: 24.69000 } },
    ],
    route: null,
    parameters: { discoveryRadius: 250, maxDistance: 20000 },
    created_at: '2026-05-14T10:00:00Z',
    updated_at: '2026-05-14T10:30:00Z',
  },
  {
    id: 'mission-3',
    name: 'Тестова місія',
    status: 'draft',
    startBase: null,
    endBase: null,
    objects: [],
    route: null,
    parameters: null,
    created_at: '2026-05-14T12:00:00Z',
    updated_at: '2026-05-14T12:00:00Z',
  },
];

/**
 * Simulate route calculation: creates a route through shifted waypoints
 */
function simulateRouteCalculation(mission: MissionDTO): RouteDTO {
  const waypoints = [];
  const startBase = mission.startBase!;
  const endBase = mission.endBase!;
  const r = mission.parameters!.discoveryRadius;

  // Start point
  waypoints.push({
    id: generateId(),
    order: 0,
    coordinates: { ...startBase },
  });

  // Generate waypoints near objects (simulating geometric optimization — shifted from center)
  const sortedObjects = [...mission.objects].sort((a, b) => {
    // Sort by distance from start to end direction
    const progressA = (a.coordinates.latitude - startBase.latitude) + (a.coordinates.longitude - startBase.longitude);
    const progressB = (b.coordinates.latitude - startBase.latitude) + (b.coordinates.longitude - startBase.longitude);
    return progressA - progressB;
  });

  // Simulate: discover ~80% of objects
  const discoveredCount = Math.max(1, Math.ceil(sortedObjects.length * 0.8));
  const discoveredObjects: string[] = [];
  const undiscoveredObjects: string[] = [];

  sortedObjects.forEach((obj, index) => {
    if (index < discoveredCount) {
      discoveredObjects.push(obj.id);
      // Shift waypoint slightly from object center (simulating geometric optimization)
      const shift = r * 0.000009; // rough meters-to-degrees approximation for display
      waypoints.push({
        id: generateId(),
        order: index + 1,
        coordinates: {
          latitude: obj.coordinates.latitude - shift * 0.3,
          longitude: obj.coordinates.longitude + shift * 0.2,
        },
      });
    } else {
      undiscoveredObjects.push(obj.id);
    }
  });

  // End point
  waypoints.push({
    id: generateId(),
    order: waypoints.length,
    coordinates: { ...endBase },
  });

  // Calculate total distance (simplified Euclidean in degrees * rough meter factor)
  let totalDistance = 0;
  for (let i = 1; i < waypoints.length; i++) {
    const prev = waypoints[i - 1].coordinates;
    const curr = waypoints[i].coordinates;
    const dlat = (curr.latitude - prev.latitude) * 110540;
    const dlon = (curr.longitude - prev.longitude) * 111320 * Math.cos(prev.latitude * Math.PI / 180);
    totalDistance += Math.sqrt(dlat * dlat + dlon * dlon);
  }

  const coverage = mission.objects.length > 0
    ? parseFloat(((discoveredObjects.length / mission.objects.length) * 100).toFixed(2))
    : 0;

  return {
    waypoints,
    stats: {
      totalDistance: parseFloat(totalDistance.toFixed(1)),
      coverage,
      discoveredObjects,
      undiscoveredObjects,
    },
  };
}

// Demo API implementation
export const demoApi = {
  auth: {
    async login(_username: string, _password: string): Promise<AuthResponseDTO> {
      return delay({
        token: 'demo-token-' + generateId(),
        refreshToken: 'demo-refresh-' + generateId(),
      });
    },

    async register(_username: string, _password: string): Promise<AuthResponseDTO> {
      return delay({
        token: 'demo-token-' + generateId(),
        refreshToken: 'demo-refresh-' + generateId(),
      });
    },

    async logout(): Promise<void> {
      return delay(undefined);
    },

    async refresh(): Promise<AuthResponseDTO> {
      return delay({
        token: 'demo-token-' + generateId(),
        refreshToken: 'demo-refresh-' + generateId(),
      });
    },
  },

  missions: {
    async getAll(): Promise<MissionListDTO> {
      return delay({
        missions: demoMissions.map(m => ({
          id: m.id,
          name: m.name,
          status: m.status,
        })),
      });
    },

    async getById(id: string): Promise<MissionDTO> {
      const mission = demoMissions.find(m => m.id === id);
      if (!mission) {
        throw new Error('Місію не знайдено');
      }
      return delay({ ...mission });
    },

    async create(data: CreateMissionDTO): Promise<MissionDTO> {
      const newMission: MissionDTO = {
        id: 'mission-' + generateId(),
        name: data.name,
        status: 'draft',
        startBase: null,
        endBase: null,
        objects: [],
        route: null,
        parameters: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      demoMissions.push(newMission);
      return delay({ ...newMission });
    },

    async update(id: string, data: UpdateMissionDTO): Promise<MissionDTO> {
      const index = demoMissions.findIndex(m => m.id === id);
      if (index === -1) throw new Error('Місію не знайдено');

      const existing = demoMissions[index];

      // Check if objects or parameters changed (reset route)
      const objectsChanged = JSON.stringify(data.objects) !== JSON.stringify(
        existing.objects.map(o => ({ number: o.number, coordinates: o.coordinates }))
      );
      const paramsChanged = JSON.stringify(data.parameters) !== JSON.stringify(existing.parameters);
      const basesChanged = JSON.stringify(data.startBase) !== JSON.stringify(existing.startBase)
        || JSON.stringify(data.endBase) !== JSON.stringify(existing.endBase);

      const shouldResetRoute = existing.route && (objectsChanged || paramsChanged || basesChanged);

      // Assign IDs to new objects
      const objects: MissionObjectDTO[] = data.objects.map((obj, idx) => ({
        id: existing.objects[idx]?.id || 'obj-' + generateId(),
        number: obj.number,
        coordinates: obj.coordinates,
      }));

      const updated: MissionDTO = {
        ...existing,
        name: data.name,
        startBase: data.startBase,
        endBase: data.endBase,
        objects,
        parameters: data.parameters,
        route: shouldResetRoute ? null : existing.route,
        status: shouldResetRoute ? 'draft' : existing.status,
        updated_at: new Date().toISOString(),
      };

      demoMissions[index] = updated;
      return delay({ ...updated });
    },

    async delete(id: string): Promise<void> {
      const index = demoMissions.findIndex(m => m.id === id);
      if (index === -1) throw new Error('Місію не знайдено');
      demoMissions.splice(index, 1);
      return delay(undefined);
    },

    async calculateRoute(id: string): Promise<MissionDTO> {
      const index = demoMissions.findIndex(m => m.id === id);
      if (index === -1) throw new Error('Місію не знайдено');

      const mission = demoMissions[index];
      if (!mission.startBase || !mission.endBase || mission.objects.length === 0 || !mission.parameters) {
        throw new Error('Не всі обов\'язкові поля заповнені');
      }

      const route = simulateRouteCalculation(mission);

      const updated: MissionDTO = {
        ...mission,
        route,
        status: 'calculated',
        updated_at: new Date().toISOString(),
      };

      demoMissions[index] = updated;
      return delay({ ...updated });
    },

    async exportRoute(id: string, missionName: string): Promise<void> {
      const mission = demoMissions.find(m => m.id === id);
      if (!mission) throw new Error('Місію не знайдено');
      if (!mission.route) throw new Error('Маршрут ще не розраховано');

      // Create and download JSON file
      const json = JSON.stringify(mission, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${missionName}_route.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return delay(undefined);
    },

    async exportWaypoints(id: string, missionName: string): Promise<void> {
      const mission = demoMissions.find(m => m.id === id);
      if (!mission) throw new Error('Місію не знайдено');
      if (!mission.route) throw new Error('Маршрут ще не розраховано');

      const waypoints = [...mission.route.waypoints].sort((a, b) => a.order - b.order);

      const payload = {
        missionId: mission.id,
        missionName: mission.name,
        totalWaypoints: waypoints.length,
        totalDistance: mission.route.stats.totalDistance,
        coverage: mission.route.stats.coverage,
        waypoints: waypoints.map(wp => ({
          order: wp.order,
          lat: wp.coordinates.latitude,
          lon: wp.coordinates.longitude,
        })),
      };

      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${missionName}_waypoints.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      return delay(undefined);
    },
  },
};

