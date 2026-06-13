// Map boundaries — fixed 15x15 km area
export const MAP_BOUNDS = {
  minLat: 50.1234,
  maxLat: 50.2584,
  minLon: 24.5678,
  maxLon: 24.7778,
} as const;

// Maximum number of objects allowed on a mission
export const MAX_OBJECTS = 500;

// Undo/redo history size
export const MAX_HISTORY_SIZE = 10;

// API base URL
export const API_BASE_URL = '/api';

// Map renderer: 'static' for the built-in SVG map, 'leaflet' for interactive Leaflet map
export const MAP_RENDERER: 'static' | 'leaflet' = 'leaflet';

