import { useRef, useState, useCallback, useEffect, type MouseEvent, type WheelEvent } from 'react';
import type { Coordinates } from '../../types';
import { coordinatesToPixel, pixelToCoordinates, formatCoordinates, radiusToPixels } from '../../utils/validation';
import type { MissionMapProps } from './types';
import './MissionMap.css';

const HIT_RADIUS = 18;
const MIN_ZOOM = 1;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.15;


interface ContextMenu {
  x: number;
  y: number;
  type: 'map' | 'object' | 'base';
  objectId?: string;
  baseType?: 'start' | 'end';
  coords?: Coordinates;
}

interface Tooltip {
  x: number;
  y: number;
  text: string;
}

export function MissionMap({ mission, onAddObject, onDeleteObject, onEditObject, onMoveBase, onDeleteBase, editingObjectId }: MissionMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });
  const [mouseCoords, setMouseCoords] = useState<Coordinates | null>(null);
  const [tooltip, setTooltip] = useState<Tooltip | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);

  // Zoom & pan state
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStart = useRef({ x: 0, y: 0, panX: 0, panY: 0 });

  const discoveredIds = mission.route?.stats.discoveredObjects ?? [];
  const discoveryRadius = mission.parameters?.discoveryRadius ?? 0;

  const updateImageSize = useCallback(() => {
    if (imgRef.current) {
      setImageSize({ width: imgRef.current.clientWidth, height: imgRef.current.clientHeight });
    }
  }, []);

  const handleImageLoad = () => { updateImageSize(); };

  useEffect(() => {
    window.addEventListener('resize', updateImageSize);
    return () => window.removeEventListener('resize', updateImageSize);
  }, [updateImageSize]);

  /** Convert viewport-relative mouse position to image-space coordinates (accounting for zoom+pan) */
  const getImagePosition = useCallback((e: MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const viewX = e.clientX - rect.left;
    const viewY = e.clientY - rect.top;
    // Convert from viewport space to image space
    const imgX = (viewX - pan.x) / scale;
    const imgY = (viewY - pan.y) / scale;
    return { x: imgX, y: imgY };
  }, [scale, pan]);

  /** Get viewport-space position relative to container */
  const getViewPosition = useCallback((e: MouseEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }, []);

  /** Find nearest object within HIT_RADIUS (adjusted for zoom) */
  const findNearestObject = useCallback((imgX: number, imgY: number): string | null => {
    if (!imageSize.width) return null;
    const hitRadius = HIT_RADIUS / scale;
    let closestId: string | null = null;
    let closestDist = hitRadius;
    for (const obj of mission.objects) {
      const pos = coordinatesToPixel(obj.coordinates, imageSize.width, imageSize.height);
      const dist = Math.sqrt((pos.x - imgX) ** 2 + (pos.y - imgY) ** 2);
      if (dist < closestDist) {
        closestDist = dist;
        closestId = obj.id;
      }
    }
    return closestId;
  }, [imageSize, mission.objects, scale]);

  // --- Zoom ---
  const clampPan = useCallback((px: number, py: number, s: number) => {
    if (!imageSize.width) return { x: px, y: py };
    const minX = Math.min(0, imageSize.width - imageSize.width * s);
    const minY = Math.min(0, imageSize.height - imageSize.height * s);
    return {
      x: Math.max(minX, Math.min(0, px)),
      y: Math.max(minY, Math.min(0, py)),
    };
  }, [imageSize]);

  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const viewX = e.clientX - rect.left;
    const viewY = e.clientY - rect.top;

    const direction = e.deltaY < 0 ? 1 : -1;
    const newScale = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale + direction * ZOOM_STEP));
    if (newScale === scale) return;

    // Zoom towards cursor: keep the point under cursor at the same position
    const ratio = newScale / scale;
    const newPanX = viewX - (viewX - pan.x) * ratio;
    const newPanY = viewY - (viewY - pan.y) * ratio;
    const clamped = clampPan(newPanX, newPanY, newScale);

    setScale(newScale);
    setPan(clamped);
    setContextMenu(null);
  }, [scale, pan, clampPan]);

  const zoomIn = () => {
    const newScale = Math.min(MAX_ZOOM, scale + ZOOM_STEP * 2);
    const cx = imageSize.width / 2;
    const cy = imageSize.height / 2;
    const ratio = newScale / scale;
    const newPan = clampPan(cx - (cx - pan.x) * ratio, cy - (cy - pan.y) * ratio, newScale);
    setScale(newScale);
    setPan(newPan);
  };

  const zoomOut = () => {
    const newScale = Math.max(MIN_ZOOM, scale - ZOOM_STEP * 2);
    const cx = imageSize.width / 2;
    const cy = imageSize.height / 2;
    const ratio = newScale / scale;
    const newPan = clampPan(cx - (cx - pan.x) * ratio, cy - (cy - pan.y) * ratio, newScale);
    setScale(newScale);
    setPan(newPan);
  };

  const resetZoom = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  // --- Pan (middle-click or left-click drag when zoomed) ---
  const handleMouseDown = useCallback((e: MouseEvent) => {
    // Start pan on middle-click or left-click when zoomed
    if (e.button === 1 || (e.button === 0 && scale > 1)) {
      e.preventDefault();
      setIsPanning(true);
      panStart.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
    }
  }, [scale, pan]);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    // Handle panning
    if (isPanning) {
      const dx = e.clientX - panStart.current.x;
      const dy = e.clientY - panStart.current.y;
      const clamped = clampPan(panStart.current.panX + dx, panStart.current.panY + dy, scale);
      setPan(clamped);
      setTooltip(null);
      return;
    }

    if (!imageSize.width) return;
    const imgPos = getImagePosition(e);
    const viewPos = getViewPosition(e);
    const coords = pixelToCoordinates(imgPos.x, imgPos.y, imageSize.width, imageSize.height);
    setMouseCoords(coords);

    // Tooltip on proximity to object
    const nearObj = findNearestObject(imgPos.x, imgPos.y);
    if (nearObj) {
      const obj = mission.objects.find(o => o.id === nearObj);
      if (obj) {
        setTooltip({ x: viewPos.x, y: viewPos.y, text: `Об'єкт ${obj.number}: ${formatCoordinates(obj.coordinates)}` });
        return;
      }
    }
    // Tooltip on proximity to bases
    const baseHitRadius = HIT_RADIUS / scale;
    if (mission.startBase) {
      const bp = coordinatesToPixel(mission.startBase, imageSize.width, imageSize.height);
      if (Math.sqrt((bp.x - imgPos.x) ** 2 + (bp.y - imgPos.y) ** 2) < baseHitRadius) {
        setTooltip({ x: viewPos.x, y: viewPos.y, text: `База А (старт): ${formatCoordinates(mission.startBase)}` });
        return;
      }
    }
    if (mission.endBase) {
      const bp = coordinatesToPixel(mission.endBase, imageSize.width, imageSize.height);
      if (Math.sqrt((bp.x - imgPos.x) ** 2 + (bp.y - imgPos.y) ** 2) < baseHitRadius) {
        setTooltip({ x: viewPos.x, y: viewPos.y, text: `База Б (фініш): ${formatCoordinates(mission.endBase)}` });
        return;
      }
    }
    setTooltip(null);
  }, [isPanning, imageSize, getImagePosition, getViewPosition, findNearestObject, mission.objects, mission.startBase, mission.endBase, scale, clampPan]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  const handleMouseLeave = () => {
    setMouseCoords(null);
    setTooltip(null);
    setIsPanning(false);
  };

  /** Right-click: proximity-based */
  const handleContextMenu = useCallback((e: MouseEvent) => {
    e.preventDefault();
    if (isPanning) return;
    setContextMenu(null);
    if (!imageSize.width) return;
    const imgPos = getImagePosition(e);
    const viewPos = getViewPosition(e);

    const nearObj = findNearestObject(imgPos.x, imgPos.y);
    if (nearObj) {
      setContextMenu({ x: viewPos.x, y: viewPos.y, type: 'object', objectId: nearObj });
      return;
    }

    // Check proximity to bases
    const baseHitRadius = HIT_RADIUS / scale;
    if (mission.startBase) {
      const bp = coordinatesToPixel(mission.startBase, imageSize.width, imageSize.height);
      if (Math.sqrt((bp.x - imgPos.x) ** 2 + (bp.y - imgPos.y) ** 2) < baseHitRadius) {
        setContextMenu({ x: viewPos.x, y: viewPos.y, type: 'base', baseType: 'start' });
        return;
      }
    }
    if (mission.endBase) {
      const bp = coordinatesToPixel(mission.endBase, imageSize.width, imageSize.height);
      if (Math.sqrt((bp.x - imgPos.x) ** 2 + (bp.y - imgPos.y) ** 2) < baseHitRadius) {
        setContextMenu({ x: viewPos.x, y: viewPos.y, type: 'base', baseType: 'end' });
        return;
      }
    }

    const coords = pixelToCoordinates(imgPos.x, imgPos.y, imageSize.width, imageSize.height);
    setContextMenu({ x: viewPos.x, y: viewPos.y, type: 'map', coords });
  }, [imageSize, getImagePosition, getViewPosition, findNearestObject, isPanning, mission.startBase, mission.endBase, scale]);

  const handleCloseContextMenu = () => setContextMenu(null);

  const radiusPx = imageSize.width ? radiusToPixels(discoveryRadius, imageSize.width) : 0;

  return (
    <div
      className="mission-map-container"
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onClick={handleCloseContextMenu}
      onWheel={handleWheel}
    >
      {/* Inner container with zoom+pan transform */}
      <div
        className="mission-map-inner"
        style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${scale})` }}
      >
        <img
          ref={imgRef}
          src="/map.png"
          alt="Карта місцевості"
          onLoad={handleImageLoad}
          draggable={false}
        />

        {imageSize.width > 0 && (
          <svg
            width={imageSize.width}
            height={imageSize.height}
            viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
            style={{ position: 'absolute', top: 0, left: 0, pointerEvents: 'none' }}
          >
            {/* Discovery radius circles */}
            {mission.objects.map(obj => {
              const pos = coordinatesToPixel(obj.coordinates, imageSize.width, imageSize.height);
              const isDiscovered = discoveredIds.includes(obj.id);
              const hasRoute = mission.route !== null;
              return (
                <circle
                  key={`radius-${obj.id}`}
                  cx={pos.x} cy={pos.y} r={radiusPx}
                  fill={hasRoute && isDiscovered ? 'rgba(255, 140, 0, 0.06)' : 'rgba(180, 80, 0, 0.04)'}
                  stroke={hasRoute && !isDiscovered ? '#999' : '#d45500'}
                  strokeWidth={1.8 / scale} strokeDasharray={`${6/scale} ${3/scale}`}
                  opacity={hasRoute && !isDiscovered ? 0.5 : 0.85}
                />
              );
            })}

            {/* Route line */}
            {mission.route && mission.route.waypoints.length > 1 && (
              <polyline
                points={[...mission.route.waypoints]
                  .sort((a, b) => a.order - b.order)
                  .map(wp => {
                    const pos = coordinatesToPixel(wp.coordinates, imageSize.width, imageSize.height);
                    return `${pos.x},${pos.y}`;
                  })
                  .join(' ')}
                fill="none" stroke="#c44d00" strokeWidth={3.5 / scale}
                strokeLinejoin="round" strokeLinecap="round" opacity="0.9"
              />
            )}

            {/* Objects */}
            {mission.objects.map(obj => {
              const pos = coordinatesToPixel(obj.coordinates, imageSize.width, imageSize.height);
              const isDiscovered = discoveredIds.includes(obj.id);
              const hasRoute = mission.route !== null;
              const isEditing = obj.id === editingObjectId;
              const fillColor = isEditing ? '#ff8800' : (hasRoute && !isDiscovered ? '#aaa' : '#2d4430');
              const strokeColor = isEditing ? '#ff4400' : '#fff';
              const r = 8 / scale;
              return (
                <g key={obj.id}>
                  {isEditing && (
                    <circle cx={pos.x} cy={pos.y} r={14 / scale} fill="none" stroke="#ff4400" strokeWidth={2.5 / scale} strokeDasharray={`${4/scale} ${2/scale}`} />
                  )}
                  <circle cx={pos.x} cy={pos.y} r={r} fill={fillColor} stroke={strokeColor} strokeWidth={2.5 / scale} />
                  <text x={pos.x} y={pos.y - 14 / scale} textAnchor="middle" fontSize={11 / scale} fontWeight="600"
                    fill={isEditing ? '#ff4400' : (hasRoute && !isDiscovered ? '#999' : '#222')}
                  >{obj.number}</text>
                </g>
              );
            })}

            {/* Start base */}
            {mission.startBase && (() => {
              const pos = coordinatesToPixel(mission.startBase, imageSize.width, imageSize.height);
              const s = 11 / scale;
              return (
                <g>
                  <rect x={pos.x - s} y={pos.y - s} width={s*2} height={s*2} fill="#2255cc" stroke="#fff" strokeWidth={2.5 / scale} rx={3 / scale} />
                  <text x={pos.x} y={pos.y + 5 / scale} textAnchor="middle" fontSize={12 / scale} fill="#fff" fontWeight="bold">A</text>
                </g>
              );
            })()}

            {/* End base */}
            {mission.endBase && (() => {
              const pos = coordinatesToPixel(mission.endBase, imageSize.width, imageSize.height);
              const s = 11 / scale;
              return (
                <g>
                  <rect x={pos.x - s} y={pos.y - s} width={s*2} height={s*2} fill="#cc2222" stroke="#fff" strokeWidth={2.5 / scale} rx={3 / scale} />
                  <text x={pos.x} y={pos.y + 5 / scale} textAnchor="middle" fontSize={12 / scale} fill="#fff" fontWeight="bold">Б</text>
                </g>
              );
            })()}

            {/* Route turn points */}
            {mission.route && mission.route.waypoints
              .filter(wp => wp.order > 0 && wp.order < mission.route!.waypoints.length - 1)
              .map(wp => {
                const pos = coordinatesToPixel(wp.coordinates, imageSize.width, imageSize.height);
                return (
                  <circle key={wp.id} cx={pos.x} cy={pos.y} r={5 / scale} fill="#c44d00" stroke="#fff" strokeWidth={1.5 / scale} opacity="0.9" />
                );
              })}
          </svg>
        )}

        {/* Interactive layer */}
        <div
          className={`map-interactive-layer ${isPanning ? 'grabbing' : ''}`}
          onContextMenu={handleContextMenu}
          onMouseDown={handleMouseDown}
          style={{ width: imageSize.width || '100%', height: imageSize.height || '100%' }}
        />
      </div>

      {/* HUD elements — outside transform, in viewport space */}

      {/* Zoom controls */}
      <div className="map-zoom-controls">
        <button onClick={zoomIn} title="Наблизити">+</button>
        <button onClick={zoomOut} title="Віддалити">−</button>
        <button onClick={resetZoom} title="Скинути масштаб" style={{ fontSize: '0.7rem' }}>1:1</button>
      </div>

      {/* Coordinates display */}
      {mouseCoords && (
        <div className="map-coordinates-display">
          {formatCoordinates(mouseCoords)}
        </div>
      )}

      {/* Zoom level */}
      {scale > 1 && (
        <div className="map-zoom-display">
          {Math.round(scale * 100)}%
        </div>
      )}

      {/* Tooltip */}
      {tooltip && !isPanning && (() => {
        const containerW = containerRef.current?.clientWidth ?? imageSize.width;
        const tx = Math.max(60, Math.min(tooltip.x, containerW - 60));
        const ty = Math.max(30, tooltip.y);
        return (
          <div className="map-tooltip" style={{ left: tx, top: ty }}>
            {tooltip.text}
          </div>
        );
      })()}

      {/* Context menu */}
      {contextMenu && (() => {
        const containerW = containerRef.current?.clientWidth ?? imageSize.width;
        const containerH = containerRef.current?.clientHeight ?? imageSize.height;
        const menuWidth = 170;
        const menuHeight = contextMenu.type === 'object' ? 80 : 120;
        const cx = Math.min(contextMenu.x, containerW - menuWidth);
        const cy = Math.min(contextMenu.y, containerH - menuHeight);
        return (
          <div className="map-context-menu" style={{ left: Math.max(0, cx), top: Math.max(0, cy) }}>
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
        );
      })()}
    </div>
  );
}
