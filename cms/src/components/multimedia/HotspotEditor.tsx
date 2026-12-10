'use client';
import { useRef, useCallback, useState, useEffect } from 'react';
import { useHotspotsStore } from '@/stores/hotspotsStore';
import type { Hotspot, HotspotTipo } from '@/types';
import {
  Plus,
  Trash2,
  X,
  Move,
  Save,
  Check,
  CircleDot,
  Square,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';

interface HotspotEditorProps {
  radiografiaId: string;
}

type ResizeHandle = 'nw' | 'ne' | 'sw' | 'se';

type DragState =
  | {
      mode: 'move-point';
      hotspotId: string;
    }
  | {
      mode: 'move-area';
      hotspotId: string;
      offsetX: number;
      offsetY: number;
      ancho: number;
      alto: number;
    }
  | {
      mode: 'resize-area';
      hotspotId: string;
      handle: ResizeHandle;
      origX: number;
      origY: number;
      origAncho: number;
      origAlto: number;
    };

interface DrawState {
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  currentX: number;
  currentY: number;
}

const MIN_DRAG_PX = 8;
const MIN_AREA_PCT = 2;
const DEFAULT_AREA_SIZE = 14;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 5;
const ZOOM_STEP = 0.25;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

export default function HotspotEditor({ radiografiaId }: HotspotEditorProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const drawRef = useRef<DrawState | null>(null);
  const zoomRef = useRef<number>(1);
  const [zoom, setZoom] = useState<number>(1);
  const [baseSize, setBaseSize] = useState<{ width: number; height: number } | null>(null);
  const [draftArea, setDraftArea] = useState<{
    x: number;
    y: number;
    ancho: number;
    alto: number;
  } | null>(null);

  const {
    radiografias,
    isLoading,
    isAddingMode,
    selectedHotspotId,
    fetchRadiografias,
    toggleAddingMode,
    addHotspot,
    updateHotspot,
    deleteHotspot,
    moveHotspot,
    resizeHotspot,
    commitHotspotPosition,
    setSelectedHotspot,
    setActiveRadiografia,
  } = useHotspotsStore();

  useEffect(() => {
    setActiveRadiografia(radiografiaId);
    if (radiografias.length === 0) {
      fetchRadiografias();
    }
  }, [radiografiaId, setActiveRadiografia, radiografias.length, fetchRadiografias]);

  const radiografia = radiografias.find(r => r.id === radiografiaId);
  const selectedHotspot = radiografia?.hotspots.find(h => h.id === selectedHotspotId);

  // Calcula el tamaño base (zoom 100%) ajustado al contenedor manteniendo la proporción real
  const computeBaseSize = useCallback(() => {
    const viewport = viewportRef.current;
    const img = imgRef.current;
    if (!viewport || !img || img.naturalWidth === 0 || img.naturalHeight === 0) return;

    const availW = Math.max(100, viewport.clientWidth - 16);
    const availH = Math.max(100, viewport.clientHeight - 16);
    const scale = Math.min(availW / img.naturalWidth, availH / img.naturalHeight, 1);

    setBaseSize({
      width: img.naturalWidth * scale,
      height: img.naturalHeight * scale,
    });
  }, []);

  // Recalcula el tamaño base cuando cambia la imagen o se redimensiona el visor
  useEffect(() => {
    zoomRef.current = 1;
    setZoom(1);
    setBaseSize(null);
    if (imgRef.current?.complete && imgRef.current.naturalWidth > 0) {
      computeBaseSize();
    }
  }, [radiografia?.url, computeBaseSize]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const observer = new ResizeObserver(() => computeBaseSize());
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [radiografia?.id, computeBaseSize]);

  // Aplica un nuevo nivel de zoom manteniendo centrado el punto indicado
  const applyZoom = useCallback((nextZoomRaw: number, clientX?: number, clientY?: number) => {
    const viewport = viewportRef.current;
    const prevZoom = zoomRef.current;
    const nextZoom = Number(clamp(nextZoomRaw, MIN_ZOOM, MAX_ZOOM).toFixed(2));
    if (nextZoom === prevZoom) return;

    zoomRef.current = nextZoom;
    setZoom(nextZoom);

    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const anchorX = clientX !== undefined ? clientX - rect.left : rect.width / 2;
    const anchorY = clientY !== undefined ? clientY - rect.top : rect.height / 2;
    const contentX = viewport.scrollLeft + anchorX;
    const contentY = viewport.scrollTop + anchorY;
    const ratio = nextZoom / prevZoom;

    requestAnimationFrame(() => {
      viewport.scrollLeft = contentX * ratio - anchorX;
      viewport.scrollTop = contentY * ratio - anchorY;
    });
  }, []);

  const handleZoomIn = useCallback(() => {
    const next = Math.round((zoomRef.current + ZOOM_STEP) / ZOOM_STEP) * ZOOM_STEP;
    applyZoom(next);
  }, [applyZoom]);

  const handleZoomOut = useCallback(() => {
    const next = Math.round((zoomRef.current - ZOOM_STEP) / ZOOM_STEP) * ZOOM_STEP;
    applyZoom(next);
  }, [applyZoom]);

  const handleZoomReset = useCallback(() => {
    zoomRef.current = 1;
    setZoom(1);
    if (viewportRef.current) {
      viewportRef.current.scrollLeft = 0;
      viewportRef.current.scrollTop = 0;
    }
  }, []);

  // Intercepta Ctrl + rueda del mouse sobre la imagen para hacer zoom sin escalar toda la página
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;

    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      applyZoom(zoomRef.current * factor, e.clientX, e.clientY);
    };

    viewport.addEventListener('wheel', handleWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', handleWheel);
  }, [radiografia?.id, applyZoom]);

  const getRelativeCoords = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      if (!containerRef.current) return null;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      const x = ((clientX - rect.left) / rect.width) * 100;
      const y = ((clientY - rect.top) / rect.height) * 100;
      return { x: clamp(x, 0, 100), y: clamp(y, 0, 100) };
    },
    []
  );

  // Limpia cualquier dibujo o arrastre si el mouse se suelta fuera del lienzo
  useEffect(() => {
    const handleWindowMouseUp = () => {
      if (dragRef.current) {
        commitHotspotPosition(radiografiaId, dragRef.current.hotspotId);
        dragRef.current = null;
      }
      if (drawRef.current) {
        drawRef.current = null;
        setDraftArea(null);
      }
    };
    window.addEventListener('mouseup', handleWindowMouseUp);
    return () => window.removeEventListener('mouseup', handleWindowMouseUp);
  }, [commitHotspotPosition, radiografiaId]);

  // Inicia la creación de un hotspot (punto si es clic, área si arrastra y suelta dentro de la imagen)
  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (!isAddingMode || e.button !== 0) return;
      const coords = getRelativeCoords(e.clientX, e.clientY);
      if (!coords) return;
      drawRef.current = {
        startX: coords.x,
        startY: coords.y,
        clientX: e.clientX,
        clientY: e.clientY,
        currentX: coords.x,
        currentY: coords.y,
      };
      setDraftArea({ x: coords.x, y: coords.y, ancho: 0, alto: 0 });
    },
    [isAddingMode, getRelativeCoords]
  );

  const handleHotspotMouseDown = useCallback(
    (e: React.MouseEvent, hotspot: Hotspot) => {
      if (isAddingMode) return;
      e.stopPropagation();
      setSelectedHotspot(hotspot.id);
      const coords = getRelativeCoords(e.clientX, e.clientY);
      if (!coords) return;

      if (hotspot.tipo === 'area' && (hotspot.ancho ?? 0) > 0 && (hotspot.alto ?? 0) > 0) {
        dragRef.current = {
          mode: 'move-area',
          hotspotId: hotspot.id,
          offsetX: coords.x - hotspot.x,
          offsetY: coords.y - hotspot.y,
          ancho: hotspot.ancho ?? DEFAULT_AREA_SIZE,
          alto: hotspot.alto ?? DEFAULT_AREA_SIZE,
        };
      } else {
        dragRef.current = {
          mode: 'move-point',
          hotspotId: hotspot.id,
        };
      }
    },
    [isAddingMode, setSelectedHotspot, getRelativeCoords]
  );

  const handleResizeMouseDown = useCallback(
    (e: React.MouseEvent, hotspot: Hotspot, handle: ResizeHandle) => {
      if (isAddingMode) return;
      e.stopPropagation();
      setSelectedHotspot(hotspot.id);
      dragRef.current = {
        mode: 'resize-area',
        hotspotId: hotspot.id,
        handle,
        origX: hotspot.x,
        origY: hotspot.y,
        origAncho: hotspot.ancho ?? DEFAULT_AREA_SIZE,
        origAlto: hotspot.alto ?? DEFAULT_AREA_SIZE,
      };
    },
    [isAddingMode, setSelectedHotspot]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const coords = getRelativeCoords(e.clientX, e.clientY);
      if (!coords) return;

      // Vista previa del área mientras se arrastra en modo agregar
      if (drawRef.current) {
        drawRef.current.currentX = coords.x;
        drawRef.current.currentY = coords.y;
        const x = Math.min(drawRef.current.startX, coords.x);
        const y = Math.min(drawRef.current.startY, coords.y);
        const ancho = Math.abs(coords.x - drawRef.current.startX);
        const alto = Math.abs(coords.y - drawRef.current.startY);
        setDraftArea({ x, y, ancho, alto });
        return;
      }

      const drag = dragRef.current;
      if (!drag) return;

      if (drag.mode === 'move-point') {
        moveHotspot(radiografiaId, drag.hotspotId, coords.x, coords.y);
      } else if (drag.mode === 'move-area') {
        const nextX = clamp(coords.x - drag.offsetX, 0, 100 - drag.ancho);
        const nextY = clamp(coords.y - drag.offsetY, 0, 100 - drag.alto);
        moveHotspot(radiografiaId, drag.hotspotId, nextX, nextY);
      } else if (drag.mode === 'resize-area') {
        const right = drag.origX + drag.origAncho;
        const bottom = drag.origY + drag.origAlto;
        let nextX = drag.origX;
        let nextY = drag.origY;
        let nextAncho = drag.origAncho;
        let nextAlto = drag.origAlto;

        if (drag.handle === 'se') {
          nextAncho = clamp(coords.x - drag.origX, MIN_AREA_PCT, 100 - drag.origX);
          nextAlto = clamp(coords.y - drag.origY, MIN_AREA_PCT, 100 - drag.origY);
        } else if (drag.handle === 'sw') {
          nextX = clamp(coords.x, 0, right - MIN_AREA_PCT);
          nextAncho = right - nextX;
          nextAlto = clamp(coords.y - drag.origY, MIN_AREA_PCT, 100 - drag.origY);
        } else if (drag.handle === 'ne') {
          nextAncho = clamp(coords.x - drag.origX, MIN_AREA_PCT, 100 - drag.origX);
          nextY = clamp(coords.y, 0, bottom - MIN_AREA_PCT);
          nextAlto = bottom - nextY;
        } else if (drag.handle === 'nw') {
          nextX = clamp(coords.x, 0, right - MIN_AREA_PCT);
          nextY = clamp(coords.y, 0, bottom - MIN_AREA_PCT);
          nextAncho = right - nextX;
          nextAlto = bottom - nextY;
        }

        resizeHotspot(radiografiaId, drag.hotspotId, nextX, nextY, nextAncho, nextAlto);
      }
    },
    [getRelativeCoords, moveHotspot, resizeHotspot, radiografiaId]
  );

  // Al soltar el botón izquierdo dentro de la imagen: crea punto o área según desplazamiento
  const handleCanvasMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (drawRef.current) {
        const draw = drawRef.current;
        drawRef.current = null;
        setDraftArea(null);

        const coords = getRelativeCoords(e.clientX, e.clientY);
        if (!coords) return;

        const distPx = Math.hypot(e.clientX - draw.clientX, e.clientY - draw.clientY);
        if (distPx < MIN_DRAG_PX) {
          addHotspot(radiografiaId, draw.startX, draw.startY, {
            tipo: 'punto',
            ancho: 0,
            alto: 0,
          });
        } else {
          const x = Math.min(draw.startX, coords.x);
          const y = Math.min(draw.startY, coords.y);
          const ancho = Math.max(MIN_AREA_PCT, Math.abs(coords.x - draw.startX));
          const alto = Math.max(MIN_AREA_PCT, Math.abs(coords.y - draw.startY));
          addHotspot(radiografiaId, x, y, {
            tipo: 'area',
            ancho: Math.min(ancho, 100 - x),
            alto: Math.min(alto, 100 - y),
          });
        }
        e.stopPropagation();
        return;
      }

      if (dragRef.current) {
        commitHotspotPosition(radiografiaId, dragRef.current.hotspotId);
        dragRef.current = null;
      }
    },
    [getRelativeCoords, addHotspot, commitHotspotPosition, radiografiaId]
  );

  if (isLoading && !radiografia) {
    return <div className="text-gray-400 text-sm">Cargando radiografía...</div>;
  }

  if (!radiografia) return <div className="text-gray-500">Radiografía no encontrada.</div>;

  return (
    <div className="flex gap-4 h-full">
      {/* Canvas area */}
      <div className="flex-1 space-y-3">
        {/* Toolbar */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={toggleAddingMode}
            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors border ${
              isAddingMode ? 'text-white' : 'text-gray-400 hover:text-white'
            }`}
            style={
              isAddingMode
                ? { background: '#C41E3A', borderColor: '#C41E3A' }
                : { borderColor: '#2a2a2a' }
            }
          >
            <Plus size={14} />
            {isAddingMode ? 'Clic para punto · Arrastra para área' : '+ Agregar Hotspot'}
          </button>
          {isAddingMode && (
            <button
              onClick={toggleAddingMode}
              className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs text-gray-400 border transition-colors hover:text-white"
              style={{ borderColor: '#2a2a2a' }}
            >
              <X size={12} />
              Cancelar
            </button>
          )}
          <span className="text-xs text-gray-600 ml-2">
            <Move size={12} className="inline mr-1" />
            Arrastra los puntos o áreas para moverlos
          </span>
        </div>

        {/* Image canvas con soporte de zoom (botones y Ctrl + rueda del mouse) */}
        <div
          className="relative w-full rounded-xl overflow-hidden"
          style={{
            background: '#0d0d0d',
            border: `2px solid ${isAddingMode ? '#C41E3A' : '#2a2a2a'}`,
          }}
        >
          <div
            ref={viewportRef}
            className="w-full h-[70vh] overflow-auto flex p-2"
          >
            <div
              ref={containerRef}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleCanvasMouseUp}
              className="relative m-auto shrink-0 select-none"
              style={{
                cursor: isAddingMode ? 'crosshair' : 'default',
                ...(baseSize
                  ? {
                      width: `${baseSize.width * zoom}px`,
                      height: `${baseSize.height * zoom}px`,
                    }
                  : {}),
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                src={radiografia.url || '/placeholder-xray.svg'}
                alt={radiografia.titulo}
                draggable={false}
                onLoad={computeBaseSize}
                className={
                  baseSize
                    ? 'block w-full h-full pointer-events-none select-none'
                    : 'block max-h-[calc(70vh-1rem)] max-w-full w-auto h-auto pointer-events-none select-none'
                }
              />

              {/* Hotspots: puntos y áreas rectangulares */}
              {radiografia.hotspots.map(hotspot =>
                hotspot.tipo === 'area' && (hotspot.ancho ?? 0) > 0 && (hotspot.alto ?? 0) > 0 ? (
                  <HotspotArea
                    key={hotspot.id}
                    hotspot={hotspot}
                    isSelected={hotspot.id === selectedHotspotId}
                    onMouseDown={e => handleHotspotMouseDown(e, hotspot)}
                    onResizeMouseDown={(e, handle) => handleResizeMouseDown(e, hotspot, handle)}
                  />
                ) : (
                  <HotspotPin
                    key={hotspot.id}
                    hotspot={hotspot}
                    isSelected={hotspot.id === selectedHotspotId}
                    onMouseDown={e => handleHotspotMouseDown(e, hotspot)}
                  />
                )
              )}

              {/* Rectángulo de vista previa mientras el usuario arrastra para marcar un área */}
              {draftArea && (draftArea.ancho > 0.3 || draftArea.alto > 0.3) && (
                <div
                  className="absolute pointer-events-none rounded-sm"
                  style={{
                    left: `${draftArea.x}%`,
                    top: `${draftArea.y}%`,
                    width: `${draftArea.ancho}%`,
                    height: `${draftArea.alto}%`,
                    border: '2px dashed #C41E3A',
                    background: 'rgba(196, 30, 58, 0.22)',
                    zIndex: 30,
                  }}
                />
              )}
            </div>
          </div>

          {/* Controles flotantes de zoom sobre el visor de imagen */}
          <div
            className="absolute bottom-3 right-3 z-30 flex items-center gap-1 px-1.5 py-1 rounded-lg shadow-lg"
            style={{
              background: 'rgba(13, 13, 13, 0.88)',
              border: '1px solid #2a2a2a',
              backdropFilter: 'blur(6px)',
            }}
          >
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoom <= MIN_ZOOM}
              title="Disminuir zoom (Ctrl + rueda abajo)"
              className="p-1.5 rounded-md text-gray-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              <ZoomOut size={14} />
            </button>
            <span className="min-w-[46px] text-center text-xs font-medium text-gray-200 select-none">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoom >= MAX_ZOOM}
              title="Aumentar zoom (Ctrl + rueda arriba)"
              className="p-1.5 rounded-md text-gray-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              <ZoomIn size={14} />
            </button>
            <div className="w-px h-4 mx-0.5" style={{ background: '#2a2a2a' }} />
            <button
              type="button"
              onClick={handleZoomReset}
              disabled={zoom === 1}
              title="Restablecer zoom (100%)"
              className="p-1.5 rounded-md text-gray-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>

        <p className="text-xs text-gray-600">
          {radiografia.hotspots.length} hotspot(s) · Haz clic en un pin o área para seleccionarlo y editarlo · Mantén Ctrl + rueda del mouse para hacer zoom
        </p>
      </div>

      {/* Sidebar: selected hotspot editor */}
      <div className="w-72 shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-white font-semibold text-sm">
            {selectedHotspot ? 'Editar Hotspot' : 'Hotspots'}
          </h3>
          {selectedHotspot && (
            <button
              onClick={() => setSelectedHotspot(null)}
              className="text-gray-400 hover:text-white p-1 rounded-md text-xs transition-colors"
              title="Cerrar edición"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {selectedHotspot ? (
          <HotspotForm
            hotspot={selectedHotspot}
            onUpdate={data => updateHotspot(radiografiaId, selectedHotspot.id, data)}
            onDelete={() => deleteHotspot(radiografiaId, selectedHotspot.id)}
            onClose={() => setSelectedHotspot(null)}
          />
        ) : (
          <div className="space-y-2">
            {radiografia.hotspots.length === 0 ? (
              <p className="text-gray-600 text-xs">
                No hay hotspots. Usa el botón &quot;+ Agregar Hotspot&quot; y haz clic (punto) o arrastra (área) sobre la imagen.
              </p>
            ) : (
              radiografia.hotspots.map(h => (
                <button
                  key={h.id}
                  onClick={() => setSelectedHotspot(h.id)}
                  className="w-full flex items-center justify-between gap-2 p-2 rounded-lg text-left text-xs text-gray-300 transition-colors hover:bg-gray-800"
                  style={{ border: '1px solid #1e1e1e' }}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-3 h-3 shrink-0 ${h.tipo === 'area' ? 'rounded-sm' : 'rounded-full'}`}
                      style={{ background: h.color ?? '#EF4444' }}
                    />
                    <span className="truncate">{h.etiqueta}</span>
                  </span>
                  <span className="text-[10px] uppercase tracking-wider text-gray-500 shrink-0">
                    {h.tipo === 'area' ? 'Área' : 'Punto'}
                  </span>
                </button>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function HotspotPin({
  hotspot,
  isSelected,
  onMouseDown,
}: {
  hotspot: Hotspot;
  isSelected: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      onMouseDown={onMouseDown}
      className="absolute hotspot-pin cursor-grab active:cursor-grabbing"
      style={{
        left: `${hotspot.x}%`,
        top: `${hotspot.y}%`,
        transform: 'translate(-50%, -50%)',
        zIndex: isSelected ? 20 : 10,
      }}
    >
      {/* Outer ring */}
      <div
        className="relative w-6 h-6 rounded-full flex items-center justify-center transition-all"
        style={{
          background: hotspot.color ?? '#EF4444',
          boxShadow: isSelected
            ? `0 0 0 3px ${hotspot.color ?? '#EF4444'}44, 0 0 12px ${hotspot.color ?? '#EF4444'}88`
            : '0 2px 8px rgba(0,0,0,0.5)',
          transform: isSelected ? 'scale(1.3)' : 'scale(1)',
        }}
      >
        <div className="w-2 h-2 bg-white rounded-full" />
      </div>
      {/* Label */}
      <div
        className="absolute left-8 top-1/2 -translate-y-1/2 whitespace-nowrap px-2 py-1 rounded text-xs font-medium text-white pointer-events-none"
        style={{ background: 'rgba(0,0,0,0.75)', border: '1px solid rgba(255,255,255,0.1)' }}
      >
        {hotspot.etiqueta}
      </div>
    </div>
  );
}

function HotspotArea({
  hotspot,
  isSelected,
  onMouseDown,
  onResizeMouseDown,
}: {
  hotspot: Hotspot;
  isSelected: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
  onResizeMouseDown: (e: React.MouseEvent, handle: ResizeHandle) => void;
}) {
  const color = hotspot.color ?? '#EF4444';
  const handles: { id: ResizeHandle; pos: string; cursor: string }[] = [
    { id: 'nw', pos: '-top-1.5 -left-1.5', cursor: 'nwse-resize' },
    { id: 'ne', pos: '-top-1.5 -right-1.5', cursor: 'nesw-resize' },
    { id: 'sw', pos: '-bottom-1.5 -left-1.5', cursor: 'nesw-resize' },
    { id: 'se', pos: '-bottom-1.5 -right-1.5', cursor: 'nwse-resize' },
  ];

  return (
    <div
      onMouseDown={onMouseDown}
      className="absolute rounded-sm cursor-move"
      style={{
        left: `${hotspot.x}%`,
        top: `${hotspot.y}%`,
        width: `${hotspot.ancho ?? DEFAULT_AREA_SIZE}%`,
        height: `${hotspot.alto ?? DEFAULT_AREA_SIZE}%`,
        background: `${color}${isSelected ? '3d' : '24'}`,
        border: `${isSelected ? 2.5 : 2}px solid ${color}`,
        boxShadow: isSelected ? `0 0 0 2px ${color}44, 0 0 12px ${color}66` : 'none',
        zIndex: isSelected ? 20 : 10,
      }}
    >
      {/* Etiqueta flotante del área */}
      <div
        className="absolute left-0 -top-7 whitespace-nowrap px-2 py-0.5 rounded text-xs font-medium text-white pointer-events-none"
        style={{ background: 'rgba(0,0,0,0.8)', border: `1px solid ${color}88` }}
      >
        {hotspot.etiqueta}
      </div>

      {/* Tiradores de redimensionamiento en las esquinas cuando está seleccionado */}
      {isSelected &&
        handles.map(h => (
          <div
            key={h.id}
            onMouseDown={e => onResizeMouseDown(e, h.id)}
            className={`absolute w-3 h-3 rounded-full bg-white ${h.pos}`}
            style={{
              border: `2px solid ${color}`,
              cursor: h.cursor,
            }}
          />
        ))}
    </div>
  );
}

function HotspotForm({
  hotspot,
  onUpdate,
  onDelete,
  onClose,
}: {
  hotspot: Hotspot;
  onUpdate: (data: Partial<Hotspot>) => void;
  onDelete: () => void;
  onClose?: () => void;
}) {
  const [etiqueta, setEtiqueta] = useState(hotspot.etiqueta);
  const [descripcion, setDescripcion] = useState(hotspot.descripcion ?? '');
  const [color, setColor] = useState(hotspot.color ?? '#EF4444');
  const [tipo, setTipo] = useState<HotspotTipo>(hotspot.tipo ?? 'punto');
  const [ancho, setAncho] = useState(hotspot.ancho ?? 0);
  const [alto, setAlto] = useState(hotspot.alto ?? 0);
  const [guardado, setGuardado] = useState(false);

  useEffect(() => {
    setEtiqueta(hotspot.etiqueta);
    setDescripcion(hotspot.descripcion ?? '');
    setColor(hotspot.color ?? '#EF4444');
    setTipo(hotspot.tipo ?? 'punto');
    setAncho(hotspot.ancho ?? 0);
    setAlto(hotspot.alto ?? 0);
    setGuardado(false);
  }, [
    hotspot.id,
    hotspot.etiqueta,
    hotspot.descripcion,
    hotspot.color,
    hotspot.tipo,
    hotspot.ancho,
    hotspot.alto,
  ]);

  // Convierte el hotspot entre Punto y Área manteniendo una posición centrada intuitiva
  const handleTipoChange = (nuevoTipo: HotspotTipo) => {
    if (nuevoTipo === tipo) return;
    setTipo(nuevoTipo);

    if (nuevoTipo === 'area') {
      const nextAncho = ancho >= MIN_AREA_PCT ? ancho : DEFAULT_AREA_SIZE;
      const nextAlto = alto >= MIN_AREA_PCT ? alto : DEFAULT_AREA_SIZE;
      const nextX = clamp(hotspot.x - nextAncho / 2, 0, 100 - nextAncho);
      const nextY = clamp(hotspot.y - nextAlto / 2, 0, 100 - nextAlto);
      setAncho(nextAncho);
      setAlto(nextAlto);
      onUpdate({ tipo: 'area', x: nextX, y: nextY, ancho: nextAncho, alto: nextAlto });
    } else {
      const centerX = clamp(hotspot.x + (hotspot.ancho ?? 0) / 2, 0, 100);
      const centerY = clamp(hotspot.y + (hotspot.alto ?? 0) / 2, 0, 100);
      setAncho(0);
      setAlto(0);
      onUpdate({ tipo: 'punto', x: centerX, y: centerY, ancho: 0, alto: 0 });
    }
  };

  // Guarda los cambios del hotspot y, tras mostrar la confirmación visual en el botón, cierra la ventana de edición
  const handleGuardar = () => {
    const payload: Partial<Hotspot> = { etiqueta, descripcion, color, tipo };
    if (tipo === 'area') {
      const safeAncho = clamp(ancho || DEFAULT_AREA_SIZE, MIN_AREA_PCT, 100 - hotspot.x);
      const safeAlto = clamp(alto || DEFAULT_AREA_SIZE, MIN_AREA_PCT, 100 - hotspot.y);
      payload.ancho = safeAncho;
      payload.alto = safeAlto;
    } else {
      payload.ancho = 0;
      payload.alto = 0;
    }
    onUpdate(payload);
    setGuardado(true);
    setTimeout(() => {
      setGuardado(false);
      onClose?.();
    }, 1200);
  };

  const COLORS = ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6', '#EC4899'];

  const inputClass =
    'w-full px-3 py-2 rounded-lg text-white text-xs focus:outline-none focus:ring-1 focus:ring-red-700 transition-all';
  const inputStyle = { background: '#1e1e1e', border: '1px solid #2a2a2a' };
  const labelClass = 'block text-xs font-semibold tracking-widest uppercase text-gray-500 mb-1';

  return (
    <div
      className="rounded-xl p-4 space-y-4"
      style={{ background: '#141414', border: '1px solid #1e1e1e' }}
    >
      {/* Selector de tipo: Punto o Seleccionar área */}
      <div>
        <label className={labelClass}>Tipo de Hotspot</label>
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-lg"
          style={{ background: '#1e1e1e', border: '1px solid #2a2a2a' }}
        >
          <button
            type="button"
            onClick={() => handleTipoChange('punto')}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors"
            style={
              tipo === 'punto'
                ? { background: '#C41E3A', color: '#ffffff' }
                : { color: '#9ca3af' }
            }
          >
            <CircleDot size={13} />
            Punto
          </button>
          <button
            type="button"
            onClick={() => handleTipoChange('area')}
            className="flex items-center justify-center gap-1.5 py-1.5 rounded-md text-xs font-medium transition-colors"
            style={
              tipo === 'area'
                ? { background: '#C41E3A', color: '#ffffff' }
                : { color: '#9ca3af' }
            }
          >
            <Square size={13} />
            Área
          </button>
        </div>
      </div>

      {/* Dimensiones ajustables cuando el hotspot es de tipo área */}
      {tipo === 'area' && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className={labelClass}>Ancho (%)</label>
            <input
              type="number"
              min={MIN_AREA_PCT}
              max={Math.round(100 - hotspot.x)}
              step={0.5}
              value={Number(ancho.toFixed(1))}
              onChange={e => {
                const v = clamp(Number(e.target.value) || MIN_AREA_PCT, MIN_AREA_PCT, 100 - hotspot.x);
                setAncho(v);
              }}
              onBlur={() => onUpdate({ ancho })}
              className={inputClass}
              style={inputStyle}
            />
          </div>
          <div>
            <label className={labelClass}>Alto (%)</label>
            <input
              type="number"
              min={MIN_AREA_PCT}
              max={Math.round(100 - hotspot.y)}
              step={0.5}
              value={Number(alto.toFixed(1))}
              onChange={e => {
                const v = clamp(Number(e.target.value) || MIN_AREA_PCT, MIN_AREA_PCT, 100 - hotspot.y);
                setAlto(v);
              }}
              onBlur={() => onUpdate({ alto })}
              className={inputClass}
              style={inputStyle}
            />
          </div>
        </div>
      )}

      <div>
        <label className={labelClass}>Etiqueta</label>
        <input
          value={etiqueta}
          onChange={e => setEtiqueta(e.target.value)}
          onBlur={() => onUpdate({ etiqueta })}
          className={inputClass}
          style={inputStyle}
        />
      </div>
      <div>
        <label className={labelClass}>Descripción</label>
        <textarea
          value={descripcion}
          onChange={e => setDescripcion(e.target.value)}
          onBlur={() => onUpdate({ descripcion })}
          rows={3}
          className={`${inputClass} resize-none`}
          style={inputStyle}
        />
      </div>
      <div>
        <label className={labelClass}>Color</label>
        <div className="flex gap-2 flex-wrap">
          {COLORS.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setColor(c);
                onUpdate({ color: c });
              }}
              className="w-6 h-6 rounded-full transition-transform hover:scale-110"
              style={{
                background: c,
                boxShadow: color === c ? `0 0 0 2px white, 0 0 0 4px ${c}` : undefined,
              }}
            />
          ))}
        </div>
      </div>
      <div className="text-xs text-gray-600">
        {tipo === 'area'
          ? `Área: (${hotspot.x.toFixed(1)}%, ${hotspot.y.toFixed(1)}%) · ${ancho.toFixed(1)}% × ${alto.toFixed(1)}%`
          : `Posición: (${hotspot.x.toFixed(1)}%, ${hotspot.y.toFixed(1)}%)`}
      </div>

      {/* Botones de acción: Guardar y Eliminar */}
      <div className="space-y-2 pt-1">
        <button
          type="button"
          onClick={handleGuardar}
          className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-semibold transition-all shadow-sm"
          style={{
            background: guardado ? '#10B981' : '#ffffff',
            color: guardado ? '#ffffff' : '#000000',
          }}
        >
          {guardado ? (
            <>
              <Check size={14} />
              Hotspot Guardado
            </>
          ) : (
            <>
              <Save size={14} />
              Guardar Hotspot
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onDelete}
          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs transition-colors hover:bg-red-900/20"
          style={{ color: '#C41E3A', border: '1px solid #C41E3A33' }}
        >
          <Trash2 size={12} />
          Eliminar Hotspot
        </button>
      </div>
    </div>
  );
}
