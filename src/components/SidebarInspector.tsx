import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  GripVertical,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Pipette,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  InspectorTab,
  ReferenceItem,
  SLOT_DISPLAY_MAP,
  StudioLayer,
} from '../types';
import { extractOutfitPalette, normalizeHex } from '../utils/studioLogic';
import { GarmentThumb } from './GarmentThumb';

interface SidebarInspectorProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  layers: StudioLayer[];
  selectedLayerId: string | null;
  activeReferences: ReferenceItem[];
  onSelectLayer: (id: string) => void;
  onToggleVisibility: (id: string) => void;
  onToggleLock: (id: string) => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onMoveLayer: (id: string, direction: 'up' | 'down') => void;
  onReorderLayers: (sourceId: string, targetId: string) => void;
  onUpdateLayer: (id: string, patch: Partial<StudioLayer>, commit?: boolean) => void;
  onResetTransform: (id: string) => void;
  onNotify: (msg: string) => void;
}

export const SidebarInspector: React.FC<SidebarInspectorProps> = ({
  activeTab,
  onTabChange,
  layers,
  selectedLayerId,
  activeReferences,
  onSelectLayer,
  onToggleVisibility,
  onToggleLock,
  onDeleteLayer,
  onDuplicateLayer,
  onMoveLayer,
  onReorderLayers,
  onUpdateLayer,
  onResetTransform,
  onNotify,
}) => {
  const selectedLayer = layers.find((l) => l.id === selectedLayerId) ?? null;
  const [hexInput, setHexInput] = useState(selectedLayer?.color ?? '#5B7C99');
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [lightboxRef, setLightboxRef] = useState<ReferenceItem | null>(null);
  const [copiedRefId, setCopiedRefId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedLayer) {
      setHexInput(selectedLayer.color.toUpperCase());
    }
  }, [selectedLayer?.id, selectedLayer?.color]);

  const outfitPalette = extractOutfitPalette(layers);

  const canModifySelected = Boolean(selectedLayer && !selectedLayer.isBase);
  const canEditTransform = Boolean(selectedLayer && !selectedLayer.isBase && !selectedLayer.locked);

  const handleHexCommit = () => {
    if (!selectedLayer || !canEditTransform) return;
    const normalized = normalizeHex(hexInput, selectedLayer.color);
    setHexInput(normalized);
    if (normalized !== selectedLayer.color) {
      onUpdateLayer(selectedLayer.id, { color: normalized }, true);
    }
  };

  const handleCopyReference = async (refItem: ReferenceItem) => {
    try {
      const response = await fetch(refItem.imageSrc);
      const blob = await response.blob();
      // Convert to PNG blob for broad ClipboardItem support
      const bitmap = await createImageBitmap(blob);
      const canvas = document.createElement('canvas');
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(bitmap, 0, 0);
      const pngBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );

      if (pngBlob && typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(`${refItem.title} — ${refItem.caption} (${refItem.material})`);
      }
      setCopiedRefId(refItem.id);
      onNotify(`Референс «${refItem.title}» скопирован в буфер`);
      setTimeout(() => setCopiedRefId((cur) => (cur === refItem.id ? null : cur)), 1800);
    } catch {
      try {
        await navigator.clipboard?.writeText(`${refItem.title} — ${refItem.caption} (${refItem.material})`);
      } catch {
        // Ignore restricted clipboard contexts
      }
      setCopiedRefId(refItem.id);
      onNotify(`Описание референса «${refItem.title}» скопировано`);
      setTimeout(() => setCopiedRefId((cur) => (cur === refItem.id ? null : cur)), 1800);
    }
  };

  return (
    <aside
      aria-label="Инспектор"
      className="w-[324px] shrink-0 h-full bg-[#1E1E24] border-l border-[#2E2E38] flex flex-col select-none"
    >
      {/* Top Segmented Tabs: Слои / Референсы */}
      <div className="p-2.5 border-b border-[#2C2C36]">
        <div
          role="tablist"
          aria-label="Разделы инспектора"
          className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#18181C] border border-[#2D2D38]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'layers'}
            onClick={() => onTabChange('layers')}
            className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'layers'
                ? 'bg-[#2C2C38] text-white shadow-sm'
                : 'text-[#969AA8] hover:text-[#E2E4EC]'
            }`}
          >
            Слои
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'references'}
            onClick={() => onTabChange('references')}
            className={`py-1.5 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'references'
                ? 'bg-[#2C2C38] text-white shadow-sm'
                : 'text-[#969AA8] hover:text-[#E2E4EC]'
            }`}
          >
            Референсы ({activeReferences.length})
          </button>
        </div>
      </div>

      {activeTab === 'layers' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Active Layer Stack List */}
          <div className="flex-1 overflow-y-auto px-2.5 py-2 space-y-1.5" data-testid="layer-list">
            {layers.map((layer) => {
              const isSelected = layer.id === selectedLayerId;
              const isDragTarget = dragOverId === layer.id && draggedId !== layer.id && !layer.isBase;
              return (
                <div
                  key={layer.id}
                  draggable={!layer.isBase}
                  onDragStart={() => {
                    if (!layer.isBase) setDraggedId(layer.id);
                  }}
                  onDragOver={(e) => {
                    if (!layer.isBase && draggedId) {
                      e.preventDefault();
                      setDragOverId(layer.id);
                    }
                  }}
                  onDragLeave={() => {
                    if (dragOverId === layer.id) setDragOverId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (draggedId && !layer.isBase) {
                      onReorderLayers(draggedId, layer.id);
                    }
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border transition-colors ${
                    isSelected
                      ? 'bg-[#5B5CE0] border-[#8B8DFF] text-white'
                      : 'bg-[#26262D] border-[#32323D] text-[#E4E6EE] hover:border-[#434353]'
                  } ${isDragTarget ? 'ring-2 ring-[#8A8CFF]' : ''} ${
                    !layer.visible ? 'opacity-55' : ''
                  }`}
                >
                  <span
                    className={`shrink-0 ${
                      layer.isBase
                        ? 'text-[#545766] cursor-not-allowed'
                        : isSelected
                        ? 'text-[#D6D8FF] cursor-grab'
                        : 'text-[#6E7282] cursor-grab'
                    }`}
                    aria-hidden="true"
                  >
                    <GripVertical className="w-3.5 h-3.5" />
                  </span>

                  <button
                    type="button"
                    onClick={() => onSelectLayer(layer.id)}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left cursor-pointer"
                  >
                    <div
                      className={`w-7 h-7 rounded-md shrink-0 flex items-center justify-center overflow-hidden ${
                        isSelected ? 'bg-[#4849BF]' : 'bg-[#1B1B21]'
                      }`}
                    >
                      <GarmentThumb
                        fillSrc={layer.fillSrc}
                        lineSrc={layer.lineSrc}
                        color={layer.color}
                        isBase={layer.isBase}
                        size={26}
                      />
                    </div>
                    <span className="text-[12px] font-medium truncate">
                      <span
                        className={`font-mono text-[11px] mr-1 ${
                          isSelected ? 'text-[#DCDDFE]' : 'text-[#9A9EAD]'
                        }`}
                      >
                        [{SLOT_DISPLAY_MAP[layer.slot]}]
                      </span>
                      {layer.name}
                    </span>
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleVisibility(layer.id)}
                      aria-label={`${layer.visible ? 'Скрыть' : 'Показать'} слой ${layer.name}`}
                      title={layer.visible ? 'Скрыть слой' : 'Показать слой'}
                      className={`p-1 rounded transition-colors cursor-pointer ${
                        isSelected
                          ? 'hover:bg-white/15 text-white'
                          : 'hover:bg-[#343440] text-[#9EA2B0]'
                      }`}
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={layer.isBase}
                      onClick={() => onToggleLock(layer.id)}
                      aria-label={`${layer.locked ? 'Разблокировать' : 'Заблокировать'} слой ${layer.name}`}
                      title={layer.isBase ? 'Базовый манекен всегда закреплён' : layer.locked ? 'Разблокировать' : 'Заблокировать'}
                      className={`p-1 rounded transition-colors ${
                        layer.isBase
                          ? 'opacity-50 cursor-not-allowed text-[#8B8F9E]'
                          : isSelected
                          ? 'hover:bg-white/15 text-white cursor-pointer'
                          : 'hover:bg-[#343440] text-[#9EA2B0] cursor-pointer'
                      }`}
                    >
                      {layer.locked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5 opacity-60" />
                      )}
                    </button>
                    {!layer.isBase && (
                      <button
                        type="button"
                        onClick={() => onDeleteLayer(layer.id)}
                        aria-label={`Удалить слой ${layer.name}`}
                        title="Быстро удалить слой"
                        className={`p-1 rounded transition-colors cursor-pointer ${
                          isSelected
                            ? 'hover:bg-[#E11D48]/35 text-[#FFD6DF] hover:text-white'
                            : 'hover:bg-[#3E242C] text-[#8E92A4] hover:text-[#FCA5A5]'
                        }`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Layer Stack Action Buttons */}
          <div className="px-2.5 py-2 border-t border-b border-[#2C2C36] bg-[#1B1B21] flex items-center gap-1">
            <button
              type="button"
              disabled={!canModifySelected}
              onClick={() => selectedLayer && onDeleteLayer(selectedLayer.id)}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#26262D] hover:bg-[#3A282E] hover:text-[#FCA5A5] disabled:opacity-40 disabled:pointer-events-none border border-[#343440] text-[10.5px] font-medium text-[#D6D8E2] whitespace-nowrap transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span>Удалить</span>
            </button>
            <button
              type="button"
              disabled={!canModifySelected}
              onClick={() => selectedLayer && onDuplicateLayer(selectedLayer.id)}
              className="flex-[1.3] flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#26262D] hover:bg-[#31313D] disabled:opacity-40 disabled:pointer-events-none border border-[#343440] text-[10.5px] font-medium text-[#D6D8E2] whitespace-nowrap transition-colors cursor-pointer"
            >
              <Copy className="w-3 h-3 shrink-0" />
              <span>Дублировать</span>
            </button>
            <button
              type="button"
              disabled={!canModifySelected}
              onClick={() => selectedLayer && onMoveLayer(selectedLayer.id, 'up')}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#26262D] hover:bg-[#31313D] disabled:opacity-40 disabled:pointer-events-none border border-[#343440] text-[10.5px] font-medium text-[#D6D8E2] whitespace-nowrap transition-colors cursor-pointer"
            >
              <ArrowUp className="w-3 h-3 shrink-0" />
              <span>Выше</span>
            </button>
            <button
              type="button"
              disabled={!canModifySelected}
              onClick={() => selectedLayer && onMoveLayer(selectedLayer.id, 'down')}
              className="flex-1 flex items-center justify-center gap-1 py-1.5 px-1.5 rounded-md bg-[#26262D] hover:bg-[#31313D] disabled:opacity-40 disabled:pointer-events-none border border-[#343440] text-[10.5px] font-medium text-[#D6D8E2] whitespace-nowrap transition-colors cursor-pointer"
            >
              <ArrowDown className="w-3 h-3 shrink-0" />
              <span>Ниже</span>
            </button>
          </div>

          {/* Properties Panel */}
          <div className="px-3.5 pt-3 pb-4 bg-[#1E1E24] space-y-2.5 overflow-y-auto max-h-[55%]">
            {selectedLayer ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[12px] font-semibold text-[#F1F2F6] truncate">
                    Свойства — {selectedLayer.name} ({SLOT_DISPLAY_MAP[selectedLayer.slot]})
                  </h3>
                  {selectedLayer.locked && (
                    <span className="text-[10.5px] text-[#9A9DAA] shrink-0">Закреплён</span>
                  )}
                </div>

                {/* Position X / Y + Reset */}
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] text-[#9A9DAA] w-[72px] shrink-0">Позиция:</span>
                  <div className="flex-1 flex items-center gap-1.5">
                    <label className="flex items-center gap-1 flex-1 bg-[#18181C] border border-[#30303C] rounded-md px-2 py-1">
                      <span className="text-[11px] text-[#838798] font-mono">X</span>
                      <input
                        type="number"
                        disabled={!canEditTransform}
                        value={Math.round(selectedLayer.x)}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, { x: Number(e.target.value) || 0 }, false)
                        }
                        onBlur={() => onUpdateLayer(selectedLayer.id, {}, true)}
                        aria-label="Позиция X"
                        className="w-full bg-transparent text-[11.5px] font-mono text-[#F1F2F6] focus:outline-none disabled:opacity-50"
                      />
                    </label>
                    <label className="flex items-center gap-1 flex-1 bg-[#18181C] border border-[#30303C] rounded-md px-2 py-1">
                      <span className="text-[11px] text-[#838798] font-mono">Y</span>
                      <input
                        type="number"
                        disabled={!canEditTransform}
                        value={Math.round(selectedLayer.y)}
                        onChange={(e) =>
                          onUpdateLayer(selectedLayer.id, { y: Number(e.target.value) || 0 }, false)
                        }
                        onBlur={() => onUpdateLayer(selectedLayer.id, {}, true)}
                        aria-label="Позиция Y"
                        className="w-full bg-transparent text-[11.5px] font-mono text-[#F1F2F6] focus:outline-none disabled:opacity-50"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={!canEditTransform}
                      onClick={() => onResetTransform(selectedLayer.id)}
                      aria-label="Сбросить трансформацию слоя"
                      title="Сбросить позицию, масштаб и поворот"
                      className="p-1.5 rounded-md bg-[#26262D] hover:bg-[#333340] border border-[#343440] text-[#C8CBD6] disabled:opacity-40 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Scale Slider */}
                <div className="flex items-center gap-2">
                  <label htmlFor="prop-scale" className="text-[11.5px] text-[#9A9DAA] w-[72px] shrink-0">
                    Масштаб:
                  </label>
                  <input
                    id="prop-scale"
                    type="range"
                    min={25}
                    max={220}
                    disabled={!canEditTransform}
                    value={selectedLayer.scale}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { scale: Number(e.target.value) }, false)
                    }
                    onMouseUp={() => onUpdateLayer(selectedLayer.id, {}, true)}
                    onTouchEnd={() => onUpdateLayer(selectedLayer.id, {}, true)}
                    className="studio-slider flex-1 disabled:opacity-40"
                  />
                  <span className="font-mono text-[11.5px] text-[#E4E6EE] bg-[#18181C] border border-[#30303C] rounded px-1.5 py-0.5 w-[50px] text-right">
                    {selectedLayer.scale}%
                  </span>
                </div>

                {/* Rotate Slider */}
                <div className="flex items-center gap-2">
                  <label htmlFor="prop-rotate" className="text-[11.5px] text-[#9A9DAA] w-[72px] shrink-0">
                    Поворот:
                  </label>
                  <input
                    id="prop-rotate"
                    type="range"
                    min={-180}
                    max={180}
                    disabled={!canEditTransform}
                    value={selectedLayer.rotation}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { rotation: Number(e.target.value) }, false)
                    }
                    onMouseUp={() => onUpdateLayer(selectedLayer.id, {}, true)}
                    onTouchEnd={() => onUpdateLayer(selectedLayer.id, {}, true)}
                    className="studio-slider flex-1 disabled:opacity-40"
                  />
                  <span className="font-mono text-[11.5px] text-[#E4E6EE] bg-[#18181C] border border-[#30303C] rounded px-1.5 py-0.5 w-[50px] text-right">
                    {selectedLayer.rotation}°
                  </span>
                </div>

                {/* Opacity Slider */}
                <div className="flex items-center gap-2">
                  <label htmlFor="prop-opacity" className="text-[11.5px] text-[#9A9DAA] w-[72px] shrink-0">
                    Прозр.:
                  </label>
                  <input
                    id="prop-opacity"
                    type="range"
                    min={0}
                    max={100}
                    disabled={!canEditTransform}
                    value={selectedLayer.opacity}
                    onChange={(e) =>
                      onUpdateLayer(selectedLayer.id, { opacity: Number(e.target.value) }, false)
                    }
                    onMouseUp={() => onUpdateLayer(selectedLayer.id, {}, true)}
                    onTouchEnd={() => onUpdateLayer(selectedLayer.id, {}, true)}
                    className="studio-slider flex-1 disabled:opacity-40"
                  />
                  <span className="font-mono text-[11.5px] text-[#E4E6EE] bg-[#18181C] border border-[#30303C] rounded px-1.5 py-0.5 w-[50px] text-right">
                    {selectedLayer.opacity}%
                  </span>
                </div>

                {/* Flip X / Flip Y */}
                <div className="flex items-center gap-2">
                  <span className="text-[11.5px] text-[#9A9DAA] w-[72px] shrink-0">Отразить:</span>
                  <div className="flex-1 grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={!canEditTransform}
                      aria-pressed={selectedLayer.flipX}
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { flipX: !selectedLayer.flipX }, true)
                      }
                      className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                        selectedLayer.flipX
                          ? 'bg-[#6366F1] border-[#8284FF] text-white'
                          : 'bg-[#26262D] border-[#343440] text-[#D8DAE4] hover:bg-[#31313D]'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Отразить X</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canEditTransform}
                      aria-pressed={selectedLayer.flipY}
                      onClick={() =>
                        onUpdateLayer(selectedLayer.id, { flipY: !selectedLayer.flipY }, true)
                      }
                      className={`flex items-center justify-center gap-1.5 py-1.5 rounded-md border text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-40 ${
                        selectedLayer.flipY
                          ? 'bg-[#6366F1] border-[#8284FF] text-white'
                          : 'bg-[#26262D] border-[#343440] text-[#D8DAE4] hover:bg-[#31313D]'
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>Отразить Y</span>
                    </button>
                  </div>
                </div>

                {/* Recolor Section */}
                <div className="pt-1 border-t border-[#2A2A34] space-y-2.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[11.5px] text-[#9A9DAA] w-[72px] shrink-0">Перекраска:</span>
                    <div className="flex-1 flex items-center gap-2">
                      <label className="relative w-7 h-7 rounded-md overflow-hidden border border-[#454556] shrink-0 cursor-pointer">
                        <input
                          type="color"
                          disabled={!canEditTransform}
                          value={normalizeHex(selectedLayer.color)}
                          onChange={(e) => {
                            const next = e.target.value.toUpperCase();
                            setHexInput(next);
                            onUpdateLayer(selectedLayer.id, { color: next }, true);
                          }}
                          aria-label="Выбрать цвет слоя"
                          className="absolute inset-0 w-10 h-10 -left-1.5 -top-1.5 cursor-pointer disabled:cursor-not-allowed"
                        />
                      </label>
                      <input
                        type="text"
                        disabled={!canEditTransform}
                        value={hexInput}
                        onChange={(e) => setHexInput(e.target.value)}
                        onBlur={handleHexCommit}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleHexCommit();
                        }}
                        aria-label="HEX-код цвета"
                        maxLength={7}
                        className="flex-1 bg-[#18181C] border border-[#30303C] rounded-md px-2.5 py-1 text-xs font-mono text-[#F1F2F6] focus:outline-none focus:border-[#6366F1] disabled:opacity-40"
                      />
                      <Pipette className="w-3.5 h-3.5 text-[#8A8EA0] shrink-0" aria-hidden="true" />
                    </div>
                  </div>

                  {/* Outfit Palette Swatches */}
                  <div>
                    <div className="text-[11px] text-[#8E92A3] mb-1.5">Цвета текущего образа</div>
                    <div className="grid grid-cols-7 gap-1.5">
                      {outfitPalette.map((hex) => {
                        const isActiveColor =
                          normalizeHex(selectedLayer.color) === normalizeHex(hex);
                        return (
                          <button
                            key={hex}
                            type="button"
                            disabled={!canEditTransform}
                            onClick={() => {
                              setHexInput(hex);
                              onUpdateLayer(selectedLayer.id, { color: hex }, true);
                            }}
                            title={`Применить цвет ${hex}`}
                            aria-label={`Применить цвет ${hex}`}
                            style={{ backgroundColor: hex }}
                            className={`h-7 rounded-md border transition-transform cursor-pointer disabled:opacity-40 ${
                              isActiveColor
                                ? 'border-white scale-105 ring-2 ring-[#6366F1]'
                                : 'border-white/20 hover:scale-105'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="py-8 text-center text-xs text-[#8C90A0]">
                Выберите слой одежды в списке или на холсте для настройки свойств и перекраски.
              </div>
            )}
          </div>
        </div>
      ) : (
        /* REFERENCES TAB */
        <div className="flex-1 overflow-y-auto p-3 space-y-3" data-testid="references-panel">
          {activeReferences.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 py-10">
              <ImageIcon className="w-8 h-8 text-[#5E6272] mb-2" />
              <p className="text-xs font-medium text-[#D2D5E0] mb-1">Нет активных референсов</p>
              <p className="text-[11px] text-[#868A9A]">
                Наденьте вещи из гардероба, чтобы увидеть фото тканей, складок и фурнитуры.
              </p>
            </div>
          ) : (
            activeReferences.map((refItem) => {
              const isCopied = copiedRefId === refItem.id;
              return (
                <article
                  key={refItem.id}
                  className="rounded-xl bg-[#26262D] border border-[#333340] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setLightboxRef(refItem)}
                    className="group relative block w-full aspect-[4/3] bg-[#18181C] overflow-hidden cursor-pointer"
                    aria-label={`Открыть референс ${refItem.title} на весь экран`}
                  >
                    <img
                      src={refItem.imageSrc}
                      alt={`${refItem.title} — ${refItem.caption}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-2.5">
                      <span className="flex items-center gap-1 text-[11px] font-medium text-white bg-black/60 px-2 py-1 rounded-md">
                        <Maximize2 className="w-3 h-3" />
                        Увеличить
                      </span>
                    </div>
                  </button>

                  <div className="p-2.5 space-y-2">
                    <div>
                      <h4 className="text-xs font-semibold text-[#F1F2F6] leading-snug">
                        {refItem.title}
                      </h4>
                      <p className="text-[11px] text-[#A2A6B6] mt-0.5">
                        {refItem.caption}
                        <span aria-hidden="true"> · </span>
                        <span className="text-[#C8CCE0] font-medium">{refItem.material}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setLightboxRef(refItem)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md bg-[#1D1D23] hover:bg-[#2F2F3B] border border-[#343442] text-[11px] font-medium text-[#D8DAE4] transition-colors cursor-pointer"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>Открыть</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyReference(refItem)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-[11px] font-medium transition-colors cursor-pointer ${
                          isCopied
                            ? 'bg-[#214A34] border-[#347D56] text-[#BBF7D0]'
                            : 'bg-[#1D1D23] hover:bg-[#2F2F3B] border-[#343442] text-[#D8DAE4]'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3 h-3" />
                            <span>Скопировано</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>В буфер</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* Fullscreen Reference Lightbox Modal */}
      {lightboxRef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Просмотр референса: ${lightboxRef.title}`}
          onClick={() => setLightboxRef(null)}
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-sm flex items-center justify-center p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full rounded-2xl bg-[#1E1E24] border border-[#353544] overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2F2F3B]">
              <div>
                <h3 className="text-sm font-semibold text-white">{lightboxRef.title}</h3>
                <p className="text-xs text-[#9EA2B2]">
                  {lightboxRef.caption} · {lightboxRef.material}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyReference(lightboxRef)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#6366F1] hover:bg-[#7577F7] text-xs font-semibold text-white cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Копировать в буфер</span>
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxRef(null)}
                  aria-label="Закрыть просмотр"
                  className="p-1.5 rounded-lg bg-[#2A2A34] hover:bg-[#363644] text-[#D6D8E2] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="bg-[#121216] max-h-[75vh] flex items-center justify-center p-4">
              <img
                src={lightboxRef.imageSrc}
                alt={lightboxRef.title}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-[68vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
