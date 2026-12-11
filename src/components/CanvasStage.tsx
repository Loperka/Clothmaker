import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dices,
  FlipHorizontal2,
  Grid3X3,
  Maximize2,
  Minus,
  Palette,
  Plus,
  Trash2,
  UserRound,
} from 'lucide-react';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CanvasBgMode,
  MannequinGender,
  StudioLayer,
} from '../types';
import { renderOutfitComposition } from '../utils/canvasExport';

interface CanvasStageProps {
  layers: StudioLayer[];
  selectedLayerId: string | null;
  mannequinName: string;
  mannequinGender: MannequinGender;
  onChangeMannequinGender: (gender: MannequinGender) => void;
  silhouetteMode: boolean;
  flipView: boolean;
  showGrid: boolean;
  bgMode: CanvasBgMode;
  onSelectLayer: (id: string | null) => void;
  onDeleteLayer: (id: string) => void;
  onUpdateLayerLive: (id: string, patch: Partial<StudioLayer>) => void;
  onCommitHistory: () => void;
  onToggleSilhouette: () => void;
  onToggleFlipView: () => void;
  onToggleGrid: () => void;
  onRandomize: () => void;
  onCycleBgMode: () => void;
  onSetBgMode: (mode: CanvasBgMode) => void;
}

type DragMode =
  | { type: 'none' }
  | { type: 'pan'; startClientX: number; startClientY: number; origPanX: number; origPanY: number }
  | { type: 'move'; layerId: string; startCanvasX: number; startCanvasY: number; origX: number; origY: number }
  | {
      type: 'scale';
      layerId: string;
      handle: string;
      centerX: number;
      centerY: number;
      startDist: number;
      origScale: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
    }
  | {
      type: 'rotate';
      layerId: string;
      centerX: number;
      centerY: number;
      startAngle: number;
      origRotation: number;
    };

const BG_LABELS: Record<CanvasBgMode, string> = {
  checkered: 'Сетка',
  gray: 'Серый',
  dark: 'Тёмный',
  white: 'Белый',
};

export const CanvasStage: React.FC<CanvasStageProps> = ({
  layers,
  selectedLayerId,
  mannequinName,
  mannequinGender,
  onChangeMannequinGender,
  silhouetteMode,
  flipView,
  showGrid,
  bgMode,
  onSelectLayer,
  onDeleteLayer,
  onUpdateLayerLive,
  onCommitHistory,
  onToggleSilhouette,
  onToggleFlipView,
  onToggleGrid,
  onRandomize,
  onSetBgMode,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const outfitCacheRef = useRef<HTMLCanvasElement | null>(null);

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [spacePressed, setSpacePressed] = useState(false);
  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const [renderVersion, setRenderVersion] = useState(0);

  const dragRef = useRef<DragMode>({ type: 'none' });
  const viewportSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 760 });
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 800, h: 760 });

  // Measure container cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(320, Math.floor(entry.contentRect.width));
        const h = Math.max(320, Math.floor(entry.contentRect.height));
        viewportSizeRef.current = { w, h };
        setViewportSize({ w, h });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Compute fit-to-screen zoom baseline (where "100%" visual zoom fits the 2000x3000 artboard neatly inside stage)
  const getBaseFitScale = useCallback(() => {
    const { w, h } = viewportSizeRef.current;
    const padX = 88;
    const padY = 148;
    return Math.min((w - padX) / CANVAS_WIDTH, (h - padY) / CANVAS_HEIGHT);
  }, []);

  const fitToScreen = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  // Spacebar tracking for Pan mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Re-composite offscreen 2000x3000 outfit whenever layers/silhouette/flipView change
  useEffect(() => {
    let cancelled = false;
    renderOutfitComposition(layers, {
      silhouetteMode,
      flipView,
    }).then((composed) => {
      if (cancelled) return;
      outfitCacheRef.current = composed;
      setRenderVersion((v) => v + 1);
    });
    return () => {
      cancelled = true;
    };
  }, [layers, silhouetteMode, flipView]);

  // Coordinate mapping between screen CSS pixels and logical 2000x3000 artboard
  const getBoardRect = useCallback(() => {
    const { w, h } = viewportSizeRef.current;
    const effectiveScale = getBaseFitScale() * zoom;
    const boardW = CANVAS_WIDTH * effectiveScale;
    const boardH = CANVAS_HEIGHT * effectiveScale;
    const boardX = (w - boardW) / 2 + pan.x;
    const boardY = (h - boardH) / 2 + pan.y - 4;
    return { boardX, boardY, boardW, boardH, scale: effectiveScale };
  }, [getBaseFitScale, zoom, pan]);

  const screenToCanvas = useCallback(
    (clientX: number, clientY: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return { x: 0, y: 0 };
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const { boardX, boardY, scale } = getBoardRect();
      let cx = (sx - boardX) / scale;
      const cy = (sy - boardY) / scale;
      if (flipView) {
        cx = CANVAS_WIDTH - cx;
      }
      return { x: cx, y: cy };
    },
    [getBoardRect, flipView]
  );

  // Selected layer screen-space geometry helper
  const getSelectedBoxScreen = useCallback(() => {
    const layer = layers.find((l) => l.id === selectedLayerId);
    if (!layer || !layer.visible || layer.isBase) return null;

    const { boardX, boardY, scale } = getBoardRect();
    const s = layer.scale / 100;
    const lw = layer.width * s;
    const lh = layer.height * s;
    const cxLogical = flipView ? CANVAS_WIDTH - (layer.x + lw / 2) : layer.x + lw / 2;
    const cyLogical = layer.y + lh / 2;

    const sx = boardX + cxLogical * scale;
    const sy = boardY + cyLogical * scale;
    const sw = lw * scale;
    const sh = lh * scale;
    const rad = ((flipView ? -layer.rotation : layer.rotation) * Math.PI) / 180;

    return { layer, sx, sy, sw, sh, rad, cxLogical, cyLogical };
  }, [layers, selectedLayerId, getBoardRect, flipView]);

  // Draw the live interactive canvas viewport
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { w, h } = viewportSize;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Workspace background
    if (bgMode === 'checkered') {
      ctx.fillStyle = '#F2F3F7';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#D5D9E3';
      const step = 20;
      const ox = ((pan.x % step) + step) % step;
      const oy = ((pan.y % step) + step) % step;
      for (let gx = ox; gx < w; gx += step) {
        for (let gy = oy; gy < h; gy += step) {
          ctx.fillRect(gx - 1, gy - 1, 2, 2);
        }
      }
    } else if (bgMode === 'gray') {
      ctx.fillStyle = '#868A94';
      ctx.fillRect(0, 0, w, h);
    } else if (bgMode === 'dark') {
      ctx.fillStyle = '#141418';
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    }

    const { boardX, boardY, boardW, boardH, scale } = getBoardRect();

    // 2. Artboard 2000x3000 frame
    ctx.save();
    if (bgMode === 'dark') {
      ctx.fillStyle = '#1D1E25';
    } else if (bgMode === 'gray') {
      ctx.fillStyle = '#A4A8B2';
    } else if (bgMode === 'white') {
      ctx.fillStyle = '#FFFFFF';
    } else {
      ctx.fillStyle = '#F7F8FB';
    }
    ctx.fillRect(boardX, boardY, boardW, boardH);

    // Crisp artboard hairline border
    ctx.strokeStyle = bgMode === 'dark' ? '#363846' : '#C5C9D6';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(boardX + 0.5, boardY + 0.5, boardW - 1, boardH - 1);

    // 3. Symmetry Center Axis (subtle vertical center line at X=1000)
    const centerX = boardX + (CANVAS_WIDTH / 2) * scale;
    ctx.save();
    ctx.strokeStyle = bgMode === 'dark' ? 'rgba(130, 140, 248, 0.25)' : 'rgba(99, 102, 241, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(centerX, boardY);
    ctx.lineTo(centerX, boardY + boardH);
    ctx.stroke();
    ctx.restore();

    // 4. Optional Academic 8-Head Artist Proportions Grid (aligned exactly to y=260..2660, 300px per head)
    if (showGrid) {
      ctx.save();
      ctx.strokeStyle = bgMode === 'dark' ? 'rgba(124, 126, 248, 0.26)' : 'rgba(79, 70, 229, 0.2)';
      ctx.lineWidth = 1;
      // Vertical 4-column guides
      for (let i = 1; i < 4; i++) {
        const x = boardX + (boardW * i) / 4;
        ctx.beginPath();
        ctx.moveTo(x, boardY);
        ctx.lineTo(x, boardY + boardH);
        ctx.stroke();
      }
      // Exact 8-head horizontal proportion lines (crown 260 .. soles 2660, 300px each)
      ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = bgMode === 'dark' ? 'rgba(165, 168, 255, 0.65)' : 'rgba(79, 70, 229, 0.55)';
      for (let head = 0; head <= 8; head++) {
        const logicalY = 260 + head * 300;
        const y = boardY + logicalY * scale;
        ctx.beginPath();
        ctx.moveTo(boardX, y);
        ctx.lineTo(boardX + boardW, y);
        ctx.stroke();
        if (head > 0) {
          ctx.fillText(`${head}H`, boardX + 6, y - 3);
        }
      }
      ctx.restore();
    }

    // 5. Render composed 2000x3000 character + clothes
    if (outfitCacheRef.current) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(boardX, boardY, boardW, boardH);
      ctx.clip();
      ctx.drawImage(outfitCacheRef.current, boardX, boardY, boardW, boardH);
      ctx.restore();
    }

    // 6. Selected Layer Bounding Box + 8 Transform Handles + Rotation Handle
    const box = getSelectedBoxScreen();
    if (box) {
      const { sx, sy, sw, sh, rad, layer } = box;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rad);

      const accent = layer.locked ? '#9A9DAA' : '#6F72F5';
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);

      if (!layer.locked) {
        ctx.beginPath();
        ctx.moveTo(0, -sh / 2);
        ctx.lineTo(0, -sh / 2 - 22);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, -sh / 2 - 24, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        const handles = [
          [-sw / 2, -sh / 2],
          [0, -sh / 2],
          [sw / 2, -sh / 2],
          [sw / 2, 0],
          [sw / 2, sh / 2],
          [0, sh / 2],
          [-sw / 2, sh / 2],
          [-sw / 2, 0],
        ];
        const hs = 8;
        for (const [hx, hy] of handles) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(hx - hs / 2, hy - hs / 2, hs, hs);
          ctx.strokeStyle = accent;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(hx - hs / 2, hy - hs / 2, hs, hs);
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }, [viewportSize, bgMode, pan, zoom, showGrid, renderVersion, getBoardRect, getSelectedBoxScreen]);

  // Mouse wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 0.91;
    setZoom((prev) => Math.max(0.25, Math.min(4, +(prev * factor).toFixed(3))));
  };

  // Hit-testing handles and layers on pointer down
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    setBgMenuOpen(false);
    if (e.button === 1 || (spacePressed && e.button === 0)) {
      e.preventDefault();
      dragRef.current = {
        type: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
      return;
    }

    if (e.button !== 0) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // 1. Check active layer transform handles first
    const box = getSelectedBoxScreen();
    if (box && !box.layer.locked) {
      const { sx, sy, sw, sh, rad, layer, cxLogical, cyLogical } = box;
      const dx = mx - sx;
      const dy = my - sy;
      const cos = Math.cos(-rad);
      const sin = Math.sin(-rad);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      const rotDist = Math.hypot(lx, ly - (-sh / 2 - 24));
      if (rotDist <= 11) {
        const startAngle = Math.atan2(my - sy, mx - sx);
        dragRef.current = {
          type: 'rotate',
          layerId: layer.id,
          centerX: sx,
          centerY: sy,
          startAngle,
          origRotation: layer.rotation,
        };
        return;
      }

      const handleDefs: [string, number, number][] = [
        ['nw', -sw / 2, -sh / 2],
        ['n', 0, -sh / 2],
        ['ne', sw / 2, -sh / 2],
        ['e', sw / 2, 0],
        ['se', sw / 2, sh / 2],
        ['s', 0, sh / 2],
        ['sw', -sw / 2, sh / 2],
        ['w', -sw / 2, 0],
      ];
      for (const [name, hx, hy] of handleDefs) {
        if (Math.abs(lx - hx) <= 10 && Math.abs(ly - hy) <= 10) {
          const startDist = Math.max(12, Math.hypot(mx - sx, my - sy));
          dragRef.current = {
            type: 'scale',
            layerId: layer.id,
            handle: name,
            centerX: cxLogical,
            centerY: cyLogical,
            startDist,
            origScale: layer.scale,
            origX: layer.x,
            origY: layer.y,
            origW: layer.width,
            origH: layer.height,
          };
          return;
        }
      }

      if (Math.abs(lx) <= sw / 2 && Math.abs(ly) <= sh / 2) {
        const pt = screenToCanvas(e.clientX, e.clientY);
        dragRef.current = {
          type: 'move',
          layerId: layer.id,
          startCanvasX: pt.x,
          startCanvasY: pt.y,
          origX: layer.x,
          origY: layer.y,
        };
        return;
      }
    }

    // 2. Hit-test topmost non-base visible layer under pointer
    const pt = screenToCanvas(e.clientX, e.clientY);
    for (const layer of layers) {
      if (layer.isBase || !layer.visible) continue;
      const s = layer.scale / 100;
      const w = layer.width * s;
      const h = layer.height * s;
      if (pt.x >= layer.x && pt.x <= layer.x + w && pt.y >= layer.y && pt.y <= layer.y + h) {
        onSelectLayer(layer.id);
        if (!layer.locked) {
          dragRef.current = {
            type: 'move',
            layerId: layer.id,
            startCanvasX: pt.x,
            startCanvasY: pt.y,
            origX: layer.x,
            origY: layer.y,
          };
        }
        return;
      }
    }

    onSelectLayer(null);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.type === 'none') return;

    if (drag.type === 'pan') {
      setPan({
        x: drag.origPanX + (e.clientX - drag.startClientX),
        y: drag.origPanY + (e.clientY - drag.startClientY),
      });
      return;
    }

    if (drag.type === 'move') {
      const pt = screenToCanvas(e.clientX, e.clientY);
      const nx = Math.round(drag.origX + (pt.x - drag.startCanvasX));
      const ny = Math.round(drag.origY + (pt.y - drag.startCanvasY));
      onUpdateLayerLive(drag.layerId, { x: nx, y: ny });
      return;
    }

    if (drag.type === 'scale') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const { boardX, boardY, scale } = getBoardRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const sx = boardX + drag.centerX * scale;
      const sy = boardY + drag.centerY * scale;
      const dist = Math.max(12, Math.hypot(mx - sx, my - sy));
      const nextScale = Math.max(25, Math.min(250, Math.round(drag.origScale * (dist / drag.startDist))));

      const oldW = drag.origW * (drag.origScale / 100);
      const oldH = drag.origH * (drag.origScale / 100);
      const newW = drag.origW * (nextScale / 100);
      const newH = drag.origH * (nextScale / 100);
      const nx = Math.round(drag.origX + (oldW - newW) / 2);
      const ny = Math.round(drag.origY + (oldH - newH) / 2);

      onUpdateLayerLive(drag.layerId, { scale: nextScale, x: nx, y: ny });
      return;
    }

    if (drag.type === 'rotate') {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const curAngle = Math.atan2(my - drag.centerY, mx - drag.centerX);
      let deltaDeg = ((curAngle - drag.startAngle) * 180) / Math.PI;
      if (flipView) deltaDeg = -deltaDeg;
      let nextRot = Math.round(drag.origRotation + deltaDeg);
      if (nextRot > 180) nextRot -= 360;
      if (nextRot < -180) nextRot += 360;
      onUpdateLayerLive(drag.layerId, { rotation: nextRot });
    }
  };

  const handleMouseUp = () => {
    if (dragRef.current.type !== 'none' && dragRef.current.type !== 'pan') {
      onCommitHistory();
    }
    dragRef.current = { type: 'none' };
  };

  const zoomPercent = Math.round(zoom * 100);
  const selectedBox = getSelectedBoxScreen();

  const quickDeletePos = selectedBox && !selectedBox.layer.locked
    ? (() => {
        const { sx, sy, sw, sh, rad } = selectedBox;
        const localX = sw / 2 + 16;
        const localY = -sh / 2 - 16;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const px = sx + localX * cos - localY * sin;
        const py = sy + localX * sin + localY * cos;
        return {
          left: Math.max(16, Math.min(viewportSize.w - 40, px)),
          top: Math.max(56, Math.min(viewportSize.h - 76, py)),
          layer: selectedBox.layer,
        };
      })()
    : null;

  return (
    <main
      ref={containerRef}
      onWheel={handleWheel}
      className="relative flex-1 min-w-0 h-full overflow-hidden select-none bg-[#F2F3F7]"
      data-testid="canvas-stage"
      data-gender={mannequinGender}
      data-silhouette={silhouetteMode ? 'on' : 'off'}
      data-flip={flipView ? 'on' : 'off'}
      data-grid={showGrid ? 'on' : 'off'}
      data-bg={bgMode}
    >
      {/* Top Info HUD Pill + Mannequin Gender Switcher */}
      <div className="pointer-events-none absolute top-3 left-0 right-0 flex justify-center px-3 z-10">
        <div className="pointer-events-auto max-w-full flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 px-3 py-1 rounded-lg bg-[#22222A]/95 border border-[#353542] shadow-md text-[11.5px] text-[#E4E6EE]">
          <span className="font-mono whitespace-nowrap">2000 × 3000 px</span>
          <span className="text-[#565868]" aria-hidden="true">|</span>
          <span className="font-mono whitespace-nowrap">{zoomPercent}%</span>
          <span className="text-[#565868]" aria-hidden="true">|</span>
          <span className="whitespace-nowrap text-[#B8BCC9]">
            Манекен: <span className="font-mono text-[#F4F5FA]">{mannequinName}</span>
          </span>
          <div
            role="group"
            aria-label="Пол манекена"
            className="flex items-center p-0.5 rounded-md bg-[#16161B] border border-[#323240]"
          >
            <button
              type="button"
              onClick={() => onChangeMannequinGender('male')}
              aria-pressed={mannequinGender === 'male'}
              title="Мужской манекен (8 голов, широкие плечи)"
              className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                mannequinGender === 'male'
                  ? 'bg-[#6366F1] text-white'
                  : 'text-[#9A9DAA] hover:text-white'
              }`}
            >
              Мужчина
            </button>
            <button
              type="button"
              onClick={() => onChangeMannequinGender('female')}
              aria-pressed={mannequinGender === 'female'}
              title="Женский манекен (8 голов, анатомический силуэт)"
              className={`px-2 py-0.5 rounded text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                mannequinGender === 'female'
                  ? 'bg-[#6366F1] text-white'
                  : 'text-[#9A9DAA] hover:text-white'
              }`}
            >
              Женщина
            </button>
          </div>
        </div>
      </div>

      {/* Quick Delete Button anchored to Active Object Bounding Box */}
      {quickDeletePos && (
        <button
          type="button"
          onClick={() => onDeleteLayer(quickDeletePos.layer.id)}
          aria-label={`Быстро удалить ${quickDeletePos.layer.name} с холста`}
          title={`Удалить ${quickDeletePos.layer.name} (Delete)`}
          style={{
            left: `${quickDeletePos.left}px`,
            top: `${quickDeletePos.top}px`,
          }}
          className="absolute -translate-x-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-[#22222A]/95 hover:bg-[#DC2626] border border-[#454558] hover:border-[#F87171] text-[#E8EAF2] hover:text-white shadow-lg flex items-center justify-center transition-colors cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      )}

      {/* Interactive HTML5 Canvas */}
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        data-testid="outfit-canvas"
        className={`w-full h-full block ${spacePressed ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
      />

      {/* Bottom Floating Toolbar — responsive wrap inside rounded container so it NEVER clips or overflows */}
      <div className="pointer-events-none absolute bottom-3 left-0 right-0 flex justify-center px-3 z-10">
        <div
          data-testid="bottom-toolbar"
          className="pointer-events-auto max-w-full flex flex-wrap items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-[#22222A]/95 border border-[#343442] shadow-lg backdrop-blur-sm"
        >
          <button
            type="button"
            onClick={onToggleSilhouette}
            aria-pressed={silhouetteMode}
            title="Режим силуэта (клавиша S)"
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              silhouetteMode
                ? 'bg-[#6366F1] text-white'
                : 'text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white'
            }`}
          >
            <UserRound className="w-3.5 h-3.5 shrink-0" />
            <span>Силуэт</span>
          </button>

          <button
            type="button"
            onClick={onToggleFlipView}
            aria-pressed={flipView}
            title="Отзеркалить вид по горизонтали"
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              flipView
                ? 'bg-[#6366F1] text-white'
                : 'text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
            <span>Отразить</span>
          </button>

          <button
            type="button"
            onClick={onToggleGrid}
            aria-pressed={showGrid}
            title="Сетка пропорций (8 голов)"
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              showGrid
                ? 'bg-[#6366F1] text-white'
                : 'text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white'
            }`}
          >
            <Grid3X3 className="w-3.5 h-3.5 shrink-0" />
            <span>Сетка</span>
          </button>

          <button
            type="button"
            onClick={onRandomize}
            title="Собрать случайный образ из гардероба"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white whitespace-nowrap transition-colors cursor-pointer"
          >
            <Dices className="w-3.5 h-3.5 shrink-0" />
            <span>Рандом</span>
          </button>

          <div className="w-px h-4 bg-[#343442] mx-0.5 hidden sm:block" aria-hidden="true" />

          {/* Background Mode Switcher */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setBgMenuOpen((o) => !o)}
              aria-expanded={bgMenuOpen}
              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white whitespace-nowrap transition-colors cursor-pointer"
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span>Фон: {BG_LABELS[bgMode]}</span>
            </button>
            {bgMenuOpen && (
              <div className="absolute bottom-full mb-2 left-0 w-36 rounded-lg bg-[#22222A] border border-[#363644] shadow-xl py-1 z-30">
                {(['checkered', 'gray', 'dark', 'white'] as CanvasBgMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onSetBgMode(mode);
                      setBgMenuOpen(false);
                    }}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      bgMode === mode
                        ? 'bg-[#6366F1]/25 text-white font-medium'
                        : 'text-[#D0D2DC] hover:bg-[#2D2D38]'
                    }`}
                  >
                    <span>{BG_LABELS[mode]}</span>
                    <span
                      className="w-3 h-3 rounded-sm border border-white/25"
                      style={{
                        background:
                          mode === 'checkered'
                            ? '#E8EAF0'
                            : mode === 'gray'
                            ? '#868A94'
                            : mode === 'dark'
                            ? '#141418'
                            : '#FFFFFF',
                      }}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="w-px h-4 bg-[#343442] mx-0.5 hidden sm:block" aria-hidden="true" />

          {/* Zoom Controls */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.15).toFixed(2)))}
              aria-label="Уменьшить масштаб"
              className="p-1 rounded-md text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono text-[11.5px] text-[#E8EAF2] min-w-[40px] text-center">
              {zoomPercent}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(4, +(z + 0.15).toFixed(2)))}
              aria-label="Увеличить масштаб"
              className="p-1 rounded-md text-[#D6D8E2] hover:bg-[#2E2E39] hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={fitToScreen}
            title="Вписать холст по размеру экрана"
            className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11.5px] font-medium bg-[#2B2B35] hover:bg-[#353543] text-[#E8EAF2] whitespace-nowrap transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3 h-3 shrink-0" />
            <span>По экрану</span>
          </button>
        </div>
      </div>
    </main>
  );
};
