import { useRef, useState, useEffect, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Coordinates } from '../../types';
import { formatCoordinates, roundCoordinates } from '../../utils/validation';
import { MAP_BOUNDS } from '../../constants';
import type { MissionMapProps } from './types';
import './LeafletMap.css';

/** Convert our Coordinates to Leaflet LatLng tuple */
function toLatLng(c: Coordinates): L.LatLngTuple {
  return [c.latitude, c.longitude];
}

interface ContextMenu {
  x: number;
  y: number;
  type: 'map' | 'object' | 'base';
  objectId?: string;
  baseType?: 'start' | 'end';
  coords?: Coordinates;
}

export function LeafletMap({ mission, onAddObject, onDeleteObject, onEditObject, onMoveBase, onDeleteBase, editingObjectId }: MissionMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);

  // Layer groups for easy cleanup
  const objectsLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const basesLayerRef = useRef<L.LayerGroup | null>(null);
  const radiusLayerRef = useRef<L.LayerGroup | null>(null);

  const [mouseCoords, setMouseCoords] = useState<Coordinates | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);

  // Keep mission data in ref for event handlers that don't re-register
  const missionRef = useRef(mission);
  missionRef.current = mission;
  const editingRef = useRef(editingObjectId);
  editingRef.current = editingObjectId;

  /** Compute bounding box of all mission points (objects + bases) */
  const getMissionBounds = useCallback((): L.LatLngBounds => {
    const points: L.LatLngTuple[] = [];
    const m = missionRef.current;
    if (m.startBase) points.push(toLatLng(m.startBase));
    if (m.endBase) points.push(toLatLng(m.endBase));
    for (const obj of m.objects) {
      points.push(toLatLng(obj.coordinates));
    }
    if (points.length === 0) {
      // Fallback to default area if no points
      return L.latLngBounds(
        [MAP_BOUNDS.minLat, MAP_BOUNDS.minLon],
        [MAP_BOUNDS.maxLat, MAP_BOUNDS.maxLon],
      );
    }
    if (points.length === 1) {
      // Single point — create a small box around it
      return L.latLngBounds(
        [points[0][0] - 0.01, points[0][1] - 0.015],
        [points[0][0] + 0.01, points[0][1] + 0.015],
      );
    }
    return L.latLngBounds(points).pad(0.1);
  }, []);

  /** Fly to mission objects */
  const fitToObjects = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const bounds = getMissionBounds();
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });
  }, [getMissionBounds]);

  // Initialize map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [
        (MAP_BOUNDS.minLat + MAP_BOUNDS.maxLat) / 2,
        (MAP_BOUNDS.minLon + MAP_BOUNDS.maxLon) / 2,
      ],
      zoom: 13,
      minZoom: 3,
      maxZoom: 18,
      // No maxBounds — user can freely navigate the whole map
      zoomControl: true,
      attributionControl: true,
    });

    // Esri World Imagery (satellite) — good for UAV missions
    L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      attribution: '&copy; Esri, Maxar, Earthstar Geographics',
      maxZoom: 19,
      crossOrigin: 'anonymous',
    }).addTo(map);

    // Fit to the mission objects/bases, or fallback to default area
    const bounds = getMissionBounds();
    map.fitBounds(bounds, { padding: [30, 30], maxZoom: 16 });

    // Create layer groups
    radiusLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    objectsLayerRef.current = L.layerGroup().addTo(map);
    basesLayerRef.current = L.layerGroup().addTo(map);

    // Mouse move → show coordinates
    map.on('mousemove', (e: L.LeafletMouseEvent) => {
      setMouseCoords(roundCoordinates({
        latitude: e.latlng.lat,
        longitude: e.latlng.lng,
      }));
    });

    map.on('mouseout', () => {
      setMouseCoords(null);
    });

    // Right-click on map → context menu
    map.on('contextmenu', (e: L.LeafletMouseEvent) => {
      e.originalEvent.preventDefault();
      const containerPoint = e.containerPoint;
      const coords = roundCoordinates({
        latitude: e.latlng.lat,
        longitude: e.latlng.lng,
      });

      // Check proximity to objects
      const m = missionRef.current;
      let nearestId: string | null = null;
      let nearestDist = 20; // pixels
      for (const obj of m.objects) {
        const objPoint = map.latLngToContainerPoint(toLatLng(obj.coordinates));
        const dist = containerPoint.distanceTo(objPoint);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestId = obj.id;
        }
      }

      if (nearestId) {
        setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'object', objectId: nearestId });
      } else {
        // Check proximity to bases
        const baseHitRadius = 20; // pixels
        if (m.startBase) {
          const basePoint = map.latLngToContainerPoint(toLatLng(m.startBase));
          if (containerPoint.distanceTo(basePoint) < baseHitRadius) {
            setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'base', baseType: 'start' });
            return;
          }
        }
        if (m.endBase) {
          const basePoint = map.latLngToContainerPoint(toLatLng(m.endBase));
          if (containerPoint.distanceTo(basePoint) < baseHitRadius) {
            setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'base', baseType: 'end' });
            return;
          }
        }

        setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'map', coords });
      }
    });

    // Click anywhere → close context menu
    map.on('click', () => {
      setContextMenu(null);
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update radius circles
  const updateRadiusLayer = useCallback(() => {
    const layer = radiusLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const m = missionRef.current;
    const r = m.parameters?.discoveryRadius ?? 0;
    if (r <= 0) return;

    const discoveredIds = m.route?.stats.discoveredObjects ?? [];
    const hasRoute = m.route !== null;

    for (const obj of m.objects) {
      const isDiscovered = discoveredIds.includes(obj.id);
      L.circle(toLatLng(obj.coordinates), {
        radius: r,
        fill: true,
        fillColor: hasRoute && isDiscovered ? '#ff8c00' : '#b45000',
        fillOpacity: hasRoute && isDiscovered ? 0.06 : 0.04,
        color: hasRoute && !isDiscovered ? '#999' : '#d45500',
        weight: 1.8,
        dashArray: '6 3',
        opacity: hasRoute && !isDiscovered ? 0.5 : 0.85,
        interactive: false,
      }).addTo(layer);
    }
  }, []);

  // Update route line
  const updateRouteLayer = useCallback(() => {
    const layer = routeLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    const m = missionRef.current;
    if (!m.route || m.route.waypoints.length < 2) return;

    const sorted = [...m.route.waypoints].sort((a, b) => a.order - b.order);
    const latlngs = sorted.map(wp => toLatLng(wp.coordinates));

    // Main route line
    L.polyline(latlngs, {
      color: '#c44d00',
      weight: 3.5,
      opacity: 0.9,
      lineJoin: 'round',
      lineCap: 'round',
      interactive: false,
    }).addTo(layer);

    // Turn points (excluding start and end)
    for (const wp of sorted) {
      if (wp.order === 0 || wp.order === sorted.length - 1) continue;
      const icon = L.divIcon({
        className: 'route-turn-marker-wrapper',
        html: '<div class="route-turn-marker"></div>',
        iconSize: [10, 10],
        iconAnchor: [5, 5],
      });
      L.marker(toLatLng(wp.coordinates), { icon, interactive: false }).addTo(layer);
    }
  }, []);

  // Update object markers
  const updateObjectsLayer = useCallback(() => {
    const layer = objectsLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const m = missionRef.current;
    const editing = editingRef.current;
    const discoveredIds = m.route?.stats.discoveredObjects ?? [];
    const hasRoute = m.route !== null;

    for (const obj of m.objects) {
      const isDiscovered = discoveredIds.includes(obj.id);
      const isEditing = obj.id === editing;

      let dotClass = 'default';
      if (isEditing) dotClass = 'editing';
      else if (hasRoute && !isDiscovered) dotClass = 'undiscovered';
      else if (hasRoute && isDiscovered) dotClass = 'discovered';

      let labelClass = '';
      if (isEditing) labelClass = 'editing';
      else if (hasRoute && !isDiscovered) labelClass = 'undiscovered';

      const icon = L.divIcon({
        className: '',
        html: `<div class="object-marker">
          <div class="object-marker-dot ${dotClass}"></div>
          <span class="object-marker-label ${labelClass}">${obj.number}</span>
        </div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker(toLatLng(obj.coordinates), { icon })
        .addTo(layer);

      // Tooltip
      marker.bindTooltip(
        `Об'єкт ${obj.number}: ${formatCoordinates(obj.coordinates)}`,
        { className: 'object-tooltip', direction: 'top', offset: [0, -12] }
      );

      // Right-click on marker
      marker.on('contextmenu', (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        e.originalEvent.stopPropagation();
        const containerPoint = map.latLngToContainerPoint(e.latlng);
        setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'object', objectId: obj.id });
      });
    }
  }, []);

  // Update base markers
  const updateBasesLayer = useCallback(() => {
    const layer = basesLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();

    const m = missionRef.current;

    if (m.startBase) {
      const icon = L.divIcon({
        className: '',
        html: '<div class="base-marker base-marker-start">A</div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      const marker = L.marker(toLatLng(m.startBase), { icon }).addTo(layer);
      marker.bindTooltip(
        `База А (старт): ${formatCoordinates(m.startBase)}`,
        { className: 'object-tooltip', direction: 'top', offset: [0, -12] }
      );
      marker.on('contextmenu', (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        e.originalEvent.stopPropagation();
        const containerPoint = map.latLngToContainerPoint(e.latlng);
        setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'base', baseType: 'start' });
      });
    }

    if (m.endBase) {
      const icon = L.divIcon({
        className: '',
        html: '<div class="base-marker base-marker-end">Б</div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      const marker = L.marker(toLatLng(m.endBase), { icon }).addTo(layer);
      marker.bindTooltip(
        `База Б (фініш): ${formatCoordinates(m.endBase)}`,
        { className: 'object-tooltip', direction: 'top', offset: [0, -12] }
      );
      marker.on('contextmenu', (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        e.originalEvent.stopPropagation();
        const containerPoint = map.latLngToContainerPoint(e.latlng);
        setContextMenu({ x: containerPoint.x, y: containerPoint.y, type: 'base', baseType: 'end' });
      });
    }
  }, []);

  // Re-render all layers when mission or editingObjectId changes
  useEffect(() => {
    updateRadiusLayer();
    updateRouteLayer();
    updateObjectsLayer();
    updateBasesLayer();
  }, [mission, editingObjectId, updateRadiusLayer, updateRouteLayer, updateObjectsLayer, updateBasesLayer]);

  const handleCloseContextMenu = () => setContextMenu(null);

  return (
    <div className="leaflet-map-wrapper" ref={wrapperRef} onClick={handleCloseContextMenu}>
      <div ref={mapContainerRef} />

      {/* Fit to objects button */}
      <button
        className="leaflet-fit-button"
        onClick={fitToObjects}
        title="Показати об'єкти"
      >
        ⊙
      </button>

      {/* Coordinates display */}
      {mouseCoords && (
        <div className="leaflet-map-coords">
          {formatCoordinates(mouseCoords)}
        </div>
      )}

      {/* Context menu */}
      {contextMenu && (
        <div
          className="leaflet-map-context-menu"
          style={{ left: contextMenu.x, top: contextMenu.y }}
        >
          {contextMenu.type === 'map' && contextMenu.coords && (
            <>
              <button onClick={() => { onAddObject(contextMenu.coords!); handleCloseContextMenu(); }}>
                Додати об'єкт тут
              </button>
              <button onClick={() => { onMoveBase('start', contextMenu.coords!); handleCloseContextMenu(); }}>
                {mission.startBase ? 'Перемістити базу А сюди' : 'Встановити базу А тут'}
              </button>
              <button onClick={() => { onMoveBase('end', contextMenu.coords!); handleCloseContextMenu(); }}>
                {mission.endBase ? 'Перемістити базу Б сюди' : 'Встановити базу Б тут'}
              </button>
            </>
          )}
          {contextMenu.type === 'object' && contextMenu.objectId && (
            <>
              <button onClick={() => { onEditObject(contextMenu.objectId!); handleCloseContextMenu(); }}>
                Редагувати
              </button>
              <button className="danger" onClick={() => { onDeleteObject(contextMenu.objectId!); handleCloseContextMenu(); }}>
                Видалити
              </button>
            </>
          )}
          {contextMenu.type === 'base' && contextMenu.baseType && (
            <>
              <button className="danger" onClick={() => { onDeleteBase(contextMenu.baseType!); handleCloseContextMenu(); }}>
                Видалити {contextMenu.baseType === 'start' ? 'базу А' : 'базу Б'}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

