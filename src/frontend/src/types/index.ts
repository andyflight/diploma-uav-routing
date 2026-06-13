// DTO types matching the backend API

export interface Coordinates {
  latitude: number;
  longitude: number;
}

export interface ParametersDTO {
  discoveryRadius: number;
  maxDistance: number;
}

export interface MissionObjectInputDTO {
  number: number;
  coordinates: Coordinates;
}

export interface MissionObjectDTO {
  id: string;
  number: number;
  coordinates: Coordinates;
}

export interface RouteObjectDTO {
  id: string;
  order: number;
  coordinates: Coordinates;
}

export interface RouteStatsDTO {
  totalDistance: number;
  coverage: number;
  discoveredObjects: string[];
  undiscoveredObjects: string[];
}

export interface RouteDTO {
  waypoints: RouteObjectDTO[];
  stats: RouteStatsDTO;
}

export type MissionStatus = 'draft' | 'calculated';

export interface MissionDTO {
  id: string;
  name: string;
  status: MissionStatus;
  startBase: Coordinates | null;
  endBase: Coordinates | null;
  objects: MissionObjectDTO[];
  route: RouteDTO | null;
  parameters: ParametersDTO | null;
  created_at: string;
  updated_at: string;
}

export interface MissionSummaryDTO {
  id: string;
  name: string;
  status: MissionStatus;
}

export interface MissionListDTO {
  missions: MissionSummaryDTO[];
}

export interface CreateMissionDTO {
  name: string;
}

export interface UpdateMissionDTO {
  name: string;
  startBase: Coordinates | null;
  endBase: Coordinates | null;
  objects: MissionObjectInputDTO[];
  parameters: ParametersDTO | null;
}

export interface ErrorDTO {
  errorCode: string;
  resource: string;
  message: string;
  details: string | null;
}

export interface AuthResponseDTO {
  token: string;
  refreshToken: string;
}

export interface LoginDTO {
  username: string;
  password: string;
}

export interface RegisterDTO {
  username: string;
  password: string;
}

export interface RefreshTokenDTO {
  refreshToken: string;
}

/** JSON format for importing mission data */
export interface MissionImportJSON {
  startBase?: { lat: number; lon: number } | null;
  endBase?: { lat: number; lon: number } | null;
  objects?: { lat: number; lon: number }[];
  discoveryRadius?: number;
  maxDistance?: number;
}

