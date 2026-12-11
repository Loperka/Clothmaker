import React, { useMemo, useRef, useState } from 'react';
import {
  Backpack,
  Check,
  Footprints,
  Hand,
  HardHat,
  Layers,
  PackageOpen,
  Plus,
  Replace,
  Search,
  Shield,
  Shirt,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  BODY_SLOTS,
  BodySlot,
  CltmPack,
  EquipMode,
  MannequinGender,
  WardrobeItem,
  WardrobeTag,
} from '../types';
import {
  getItemSupportedGenders,
  isProtectedTag,
  resolveItemForGender,
} from '../utils/studioLogic';
import { GarmentThumb } from './GarmentThumb';

interface SidebarWardrobeProps {
  items: WardrobeItem[];
  packs: CltmPack[];
  mannequinGender: MannequinGender;
  selectedPackId: string;
  onSelectPack: (packId: string) => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  equipMode: EquipMode;
  onEquipModeChange: (mode: EquipMode) => void;
  activeSlot: BodySlot | 'all';
  onActiveSlotChange: (slot: BodySlot | 'all') => void;
  activeTag: WardrobeTag;
  onActiveTagChange: (tag: WardrobeTag) => void;
  availableTags: string[];
  onAddCustomTag: (tag: string) => void;
  onRemoveTag: (tag: string) => void;
  onToggleItemTag: (itemId: string, tag: string) => void;
  onDeleteWardrobeItem: (itemId: string) => void;
  equippedItemIds: Set<string>;
  selectedItemId: string | null;
  onEquipItem: (item: WardrobeItem) => void;
  onImportCltmLib: (file: File) => void;
}

const SLOT_ICONS: Record<BodySlot, React.ReactNode> = {
  head: <HardHat className="w-4 h-4" />,
  neck: <Sparkles className="w-4 h-4" />,
  torso: <Shirt className="w-4 h-4" />,
  arms: <Shield className="w-4 h-4" />,
  hands: <Hand className="w-4 h-4" />,
  legs: (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3h12l-1 18h-4l-1-9-1 9H7L6 3z" />
    </svg>
  ),
  feet: <Footprints className="w-4 h-4" />,
  back: <Backpack className="w-4 h-4" />,
};

export const SidebarWardrobe: React.FC<SidebarWardrobeProps> = ({
  items,
  packs,
  mannequinGender,
  selectedPackId,
  onSelectPack,
  searchQuery,
  onSearchChange,
  equipMode,
  onEquipModeChange,
  activeSlot,
  onActiveSlotChange,
  activeTag,
  onActiveTagChange,
  availableTags,
  onAddCustomTag,
  onRemoveTag,
  onToggleItemTag,
  onDeleteWardrobeItem,
  equippedItemIds,
  selectedItemId,
  onEquipItem,
  onImportCltmLib,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [addingTag, setAddingTag] = useState(false);
  const [newTagInput, setNewTagInput] = useState('');
  const [tagMenuItemId, setTagMenuItemId] = useState<string | null>(null);

  const assignableTags = useMemo(
    () => availableTags.filter((t) => t !== 'Все'),
    [availableTags]
  );

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedPackId !== 'all' && item.packId !== selectedPackId) return false;
      if (activeSlot !== 'all' && item.slot !== activeSlot) return false;
      if (activeTag !== 'Все' && !item.tags.includes(activeTag)) return false;
      if (q) {
        const hay = `${item.name} ${item.tags.join(' ')} ${item.slot}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, selectedPackId, activeSlot, activeTag, searchQuery]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportCltmLib(file);
    }
    e.target.value = '';
  };

  const handleCreateTagSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagInput.trim()) return;
    onAddCustomTag(newTagInput);
    setNewTagInput('');
    setAddingTag(false);
  };

  return (
    <aside
      aria-label="Гардероб"
      className="w-[292px] shrink-0 h-full bg-[#1E1E24] border-r border-[#2E2E38] flex flex-col select-none"
      onClick={() => {
        if (tagMenuItemId) setTagMenuItemId(null);
      }}
    >
      {/* Top Wardrobe Header + Mode Switch */}
      <div className="px-3.5 pt-3.5 pb-2.5 space-y-2.5 border-b border-[#2A2A34]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[12px] font-bold tracking-[0.06em] text-[#E6E8F0]">
            WARDROBE
          </h2>
          {/* Equip mode segmented switch: Заменить / Наслоить */}
          <div
            role="group"
            aria-label="Режим добавления вещей"
            className="flex items-center p-0.5 rounded-md bg-[#18181C] border border-[#2F2F3A]"
          >
            <button
              type="button"
              onClick={() => onEquipModeChange('replace')}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                equipMode === 'replace'
                  ? 'bg-[#6366F1] text-white'
                  : 'text-[#9A9DAA] hover:text-[#E4E6EE]'
              }`}
              title="Клик заменяет вещь в выбранном слоте"
            >
              <Replace className="w-3 h-3" />
              <span>Заменить</span>
            </button>
            <button
              type="button"
              onClick={() => onEquipModeChange('stack')}
              className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                equipMode === 'stack'
                  ? 'bg-[#6366F1] text-white'
                  : 'text-[#9A9DAA] hover:text-[#E4E6EE]'
              }`}
              title="Клик добавляет вещь новым слоем поверх"
            >
              <Layers className="w-3 h-3" />
              <span>Наслоить</span>
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#7F8394] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Поиск ассетов (куртка, худи...)"
            aria-label="Поиск ассетов"
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#18181C] border border-[#30303B] text-xs text-[#F1F2F6] placeholder-[#7B7F8F] focus:outline-none focus:border-[#6366F1] transition-colors"
          />
        </div>

        {/* Body Slot Tabs */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-[11px] font-medium text-[#9A9DAA]">Слоты тела</span>
            {activeSlot !== 'all' && (
              <button
                type="button"
                onClick={() => onActiveSlotChange('all')}
                className="text-[11px] text-[#8487FA] hover:text-[#A5A7FF] cursor-pointer"
              >
                Показать все
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {BODY_SLOTS.map((slot) => {
              const isActive = activeSlot === slot.id;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => onActiveSlotChange(isActive ? 'all' : slot.id)}
                  aria-pressed={isActive}
                  title={`${slot.label} (${slot.shortLabel})`}
                  className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-lg border text-[10px] font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#6366F1]/25 border-[#6366F1] text-white'
                      : 'bg-[#26262D] border-[#31313D] text-[#B8BCC9] hover:border-[#454556] hover:text-white'
                  }`}
                >
                  <span className={isActive ? 'text-[#A5A8FF]' : 'text-[#9A9DAA]'}>
                    {SLOT_ICONS[slot.id]}
                  </span>
                  <span className="truncate max-w-full">{slot.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Filter Tag Bar — Any tag EXCEPT "Все", "Мужчина", "Женщина" can be deleted */}
        <div className="space-y-1.5 pt-0.5">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Фильтр по тегам">
            {availableTags.map((tag) => {
              const isActive = activeTag === tag;
              const canDelete = !isProtectedTag(tag);
              return (
                <div
                  key={tag}
                  className={`inline-flex items-center rounded-md transition-colors ${
                    isActive
                      ? 'bg-[#6366F1] text-white'
                      : 'bg-[#26262D] text-[#A8ACB9] hover:bg-[#30303B] hover:text-white'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onActiveTagChange(tag)}
                    aria-pressed={isActive}
                    className={`py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                      canDelete ? 'pl-2 pr-1' : 'px-2'
                    }`}
                  >
                    {tag}
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTag(tag);
                      }}
                      aria-label={`Удалить тег ${tag}`}
                      title={`Удалить тег «${tag}»`}
                      className={`pr-1.5 pl-0.5 py-1 rounded-r-md cursor-pointer transition-colors ${
                        isActive
                          ? 'text-white/80 hover:text-white'
                          : 'text-[#848899] hover:text-[#FCA5A5]'
                      }`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              );
            })}

            {!addingTag && (
              <button
                type="button"
                onClick={() => setAddingTag(true)}
                aria-label="Создать свой тег"
                title="Создать свой тег"
                className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-dashed border-[#444658] hover:border-[#6366F1] text-[11px] font-medium text-[#A4A8FC] hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Тег</span>
              </button>
            )}
          </div>

          {addingTag && (
            <form onSubmit={handleCreateTagSubmit} className="flex items-center gap-1">
              <input
                type="text"
                autoFocus
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setAddingTag(false);
                    setNewTagInput('');
                  }
                }}
                placeholder="Новый тег (напр. Киберпанк)"
                aria-label="Название нового тега"
                maxLength={24}
                className="flex-1 min-w-0 px-2 py-1 rounded-md bg-[#18181C] border border-[#6366F1] text-[11px] text-white placeholder-[#787C8D] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Сохранить тег"
                className="p-1.5 rounded-md bg-[#6366F1] hover:bg-[#7577F7] text-white cursor-pointer"
              >
                <Check className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingTag(false);
                  setNewTagInput('');
                }}
                aria-label="Отменить создание тега"
                className="p-1.5 rounded-md bg-[#26262D] hover:bg-[#343440] text-[#B8BCC9] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Scrollable Garment Grid (Deduplicated: 1 card per item, auto-adapts to active mannequin gender) */}
      <div className="flex-1 overflow-y-auto px-3 py-3">
        {filteredItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8">
            <PackageOpen className="w-8 h-8 text-[#5E6272] mb-2" />
            <p className="text-xs font-medium text-[#C8CBD6] mb-1">Ассеты не найдены</p>
            <p className="text-[11px] text-[#848899] mb-3">
              Измените фильтр или импортируйте свой пак .CltMLib
            </p>
            <button
              type="button"
              onClick={() => {
                onSearchChange('');
                onActiveSlotChange('all');
                onActiveTagChange('Все');
              }}
              className="px-3 py-1.5 rounded-md bg-[#2A2A35] hover:bg-[#353543] text-xs text-[#E8EAF2] cursor-pointer"
            >
              Сбросить фильтры
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            {filteredItems.map((item) => {
              const isSelected = selectedItemId === item.id;
              const isEquipped = equippedItemIds.has(item.id);
              const isTagMenuOpen = tagMenuItemId === item.id;
              const resolvedPreview = resolveItemForGender(item, mannequinGender);
              const supported = getItemSupportedGenders(item);
              const genderCode =
                supported.male && supported.female
                  ? 'М/Ж'
                  : supported.male
                  ? 'М'
                  : 'Ж';

              return (
                <div
                  key={item.id}
                  className={`relative group rounded-xl border transition-all ${
                    isSelected
                      ? 'bg-[#5B5CE0] border-[#8A8CFF] text-white shadow-sm'
                      : isEquipped
                      ? 'bg-[#2A2A35] border-[#4B4D78] text-[#F1F2F6] hover:border-[#6366F1]'
                      : 'bg-[#26262D] border-[#32323E] text-[#E6E8F0] hover:bg-[#2C2C35] hover:border-[#444454]'
                  }`}
                >
                  {/* Main Equip Click Surface */}
                  <button
                    type="button"
                    onClick={() => onEquipItem(item)}
                    className="w-full text-left p-2 flex flex-col cursor-pointer"
                  >
                    <div
                      className={`relative w-full h-[76px] rounded-lg flex items-center justify-center mb-2 overflow-hidden ${
                        isSelected ? 'bg-[#4B4CC8]/60' : 'bg-[#1D1D23]'
                      }`}
                    >
                      <GarmentThumb
                        fillSrc={resolvedPreview.fillSrc}
                        lineSrc={resolvedPreview.lineSrc}
                        color={item.defaultColor}
                        size={70}
                      />
                      <span
                        title={
                          genderCode === 'М/Ж'
                            ? 'Адаптивная модель: есть мужской и женский варианты'
                            : genderCode === 'М'
                            ? 'Вариант для мужского манекена'
                            : 'Вариант для женского манекена'
                        }
                        className={`absolute bottom-1 left-1 px-1 py-0.5 rounded text-[9px] font-mono font-semibold leading-none ${
                          isSelected
                            ? 'bg-black/35 text-white/95'
                            : 'bg-[#15151A]/85 text-[#A4A8BE] border border-[#2F2F3C]'
                        }`}
                      >
                        {genderCode}
                      </span>
                    </div>
                    <div className="text-[11.5px] font-semibold leading-snug line-clamp-2 w-full">
                      {item.name}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 truncate w-full ${
                        isSelected ? 'text-[#DCDDFE]' : 'text-[#8F93A4]'
                      }`}
                    >
                      {item.tags.length > 0 ? item.tags.join(' · ') : 'Без тегов'}
                    </div>
                  </button>

                  {/* Top-right Card Quick Actions: Assign Tags + Delete from Wardrobe */}
                  <div
                    className={`absolute top-1.5 right-1.5 flex items-center gap-0.5 transition-opacity ${
                      isTagMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setTagMenuItemId(isTagMenuOpen ? null : item.id)}
                      aria-label={`Назначить теги для ${item.name}`}
                      title="Назначить теги"
                      className="p-1 rounded-md bg-[#18181C]/90 hover:bg-[#6366F1] border border-[#393948] text-[#D2D6E4] hover:text-white transition-colors cursor-pointer"
                    >
                      <Tag className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWardrobeItem(item.id)}
                      aria-label={`Удалить ${item.name} из гардероба`}
                      title="Удалить из гардероба"
                      className="p-1 rounded-md bg-[#18181C]/90 hover:bg-[#DC2626] border border-[#393948] text-[#D2D6E4] hover:text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>

                  {/* Inline Tag Assignment Popover */}
                  {isTagMenuOpen && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute left-1 right-1 top-8 z-30 rounded-lg bg-[#1A1A21] border border-[#454558] shadow-2xl p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between pb-1 border-b border-[#2C2C38]">
                        <span className="text-[10px] font-semibold text-[#C8CCD8]">Теги вещи</span>
                        <button
                          type="button"
                          onClick={() => setTagMenuItemId(null)}
                          aria-label="Закрыть меню тегов"
                          className="text-[#8E92A4] hover:text-white cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto space-y-0.5">
                        {assignableTags.map((t) => {
                          const assigned = item.tags.includes(t);
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => onToggleItemTag(item.id, t)}
                              className={`w-full flex items-center justify-between px-1.5 py-1 rounded text-[10.5px] transition-colors cursor-pointer ${
                                assigned
                                  ? 'bg-[#6366F1]/25 text-white font-medium'
                                  : 'text-[#AEB2C2] hover:bg-[#262632] hover:text-white'
                              }`}
                            >
                              <span className="truncate">{t}</span>
                              {assigned && <Check className="w-3 h-3 text-[#9FA2FF] shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Bottom Library Selector & Import .CltMLib */}
      <div className="p-3 border-t border-[#2E2E38] bg-[#1B1B21] space-y-2">
        <div className="flex items-center gap-2">
          <label htmlFor="pack-selector" className="sr-only">
            Активная библиотека
          </label>
          <select
            id="pack-selector"
            value={selectedPackId}
            onChange={(e) => onSelectPack(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg bg-[#26262D] border border-[#343442] text-[11.5px] text-[#DCE0EB] focus:outline-none focus:border-[#6366F1]"
          >
            <option value="all">Все библиотеки ({items.length})</option>
            {packs.map((pack) => (
              <option key={pack.id} value={pack.id}>
                {pack.name} ({pack.itemCount})
              </option>
            ))}
          </select>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".cltmlib,.CltMLib,.zip"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Загрузить файл .CltMLib"
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#26262D] hover:bg-[#31313D] border border-[#383846] text-xs font-semibold text-[#EFF1F8] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-[#8B8DFC]" />
          <span>Импорт .CltMLib</span>
        </button>
      </div>
    </aside>
  );
};
