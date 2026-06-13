import type { Coordinates } from '../types';
import { MAP_BOUNDS } from '../constants';

/**
 * Check if coordinates are within the allowed map boundaries
 */
export function isValidCoordinates(coords: Coordinates): boolean {
  return (
    coords.latitude >= MAP_BOUNDS.minLat &&
    coords.latitude <= MAP_BOUNDS.maxLat &&
    coords.longitude >= MAP_BOUNDS.minLon &&
    coords.longitude <= MAP_BOUNDS.maxLon
  );
}

/**
 * Validate that a mission has all required fields to calculate the route
 */
export function canCalculateRoute(
  startBase: Coordinates | null,
  endBase: Coordinates | null,
  objectsCount: number,
  discoveryRadius: number | null,
  maxDistance: number | null
): { valid: boolean; message: string | null } {
  if (!startBase) {
    return { valid: false, message: 'Не вказано початкову базу' };
  }
  if (!endBase) {
    return { valid: false, message: 'Не вказано кінцеву базу' };
  }
  if (objectsCount === 0) {
    return { valid: false, message: 'Додайте хоча б один об\'єкт для обстеження' };
  }
  if (!discoveryRadius || discoveryRadius <= 0) {
    return { valid: false, message: 'Вкажіть радіус розпізнавання (> 0)' };
  }
  if (!maxDistance || maxDistance <= 0) {
    return { valid: false, message: 'Вкажіть максимальну дальність польоту (> 0)' };
  }
  return { valid: true, message: null };
}

/**
 * Format coordinates for display
 */
export function formatCoordinates(coords: Coordinates): string {
  const latAbs = Math.abs(coords.latitude).toFixed(5);
  const lonAbs = Math.abs(coords.longitude).toFixed(5);
  return `${latAbs}° ${coords.latitude >= 0 ? 'N' : 'S'}, ${lonAbs}° ${coords.longitude >= 0 ? 'E' : 'W'}`;
}

export function formatLat(lat: number): string {
  return `${Math.abs(lat).toFixed(5)}° ${lat >= 0 ? 'N' : 'S'}`;
}

export function formatLon(lon: number): string {
  return `${Math.abs(lon).toFixed(5)}° ${lon >= 0 ? 'E' : 'W'}`;
}

/**
 * Parse a display string back to a signed number.
 * Handles plain numbers ("50.12345", "-5.12345") and
 * formatted strings ("50.12345° N", "5.12345° S", "24.50000° E", "5.50000° W").
 */
export function parseCoordDisplay(display: string): number {
  const trimmed = display.trimEnd();
  const isNegDir = trimmed.endsWith('S') || trimmed.endsWith('W');
  const num = parseFloat(trimmed);
  if (isNaN(num)) return NaN;
  return isNegDir ? -Math.abs(num) : num;
}

/**
 * Round coordinates to 5 decimal places
 */
export function roundCoordinates(coords: Coordinates): Coordinates {
  return {
    latitude: Math.round(coords.latitude * 100000) / 100000,
    longitude: Math.round(coords.longitude * 100000) / 100000,
  };
}

/**
 * Convert pixel position on map image to coordinates
 */
export function pixelToCoordinates(
  pixelX: number,
  pixelY: number,
  imageWidth: number,
  imageHeight: number
): Coordinates {
  const latitude = MAP_BOUNDS.maxLat - (pixelY / imageHeight) * (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat);
  const longitude = MAP_BOUNDS.minLon + (pixelX / imageWidth) * (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon);
  return roundCoordinates({ latitude, longitude });
}

/**
 * Convert coordinates to pixel position on map image
 */
export function coordinatesToPixel(
  coords: Coordinates,
  imageWidth: number,
  imageHeight: number
): { x: number; y: number } {
  const x = ((coords.longitude - MAP_BOUNDS.minLon) / (MAP_BOUNDS.maxLon - MAP_BOUNDS.minLon)) * imageWidth;
  const y = ((MAP_BOUNDS.maxLat - coords.latitude) / (MAP_BOUNDS.maxLat - MAP_BOUNDS.minLat)) * imageHeight;
  return { x, y };
}

/**
 * Convert discovery radius in meters to pixels on map
 */
export function radiusToPixels(
  radiusMeters: number,
  imageWidth: number
): number {
  // Map width in meters (approximately 15km)
  const mapWidthMeters = 15000;
  return (radiusMeters / mapWidthMeters) * imageWidth;
}


