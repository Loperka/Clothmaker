import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Image as ImageIcon,
  Keyboard,
  LayoutGrid,
  MonitorDown,
  PackagePlus,
  Redo2,
  Save,
  Undo2,
  UserRound,
  X,
} from 'lucide-react';
import {
  BodySlot,
  CanvasBgMode,
  CltmPack,
  CltmProjectFile,
  EquipMode,
  HistoryState,
  InspectorTab,
  MannequinGender,
  PROTECTED_TAGS,
  ReferenceItem,
  StudioLayer,
  WARDROBE_TAGS,
  WardrobeItem,
  WardrobeTag,
} from './types';
import {
  createInitialLayers,
  getBaseMannequinLayer,
  getMannequinName,
  STARTER_PACK,
  STARTER_WARDROBE,
} from './starterAssets';
import {
  addCustomTag,
  buildRandomOutfit,
  deleteLayerFromStack,
  duplicateLayerInStack,
  equipItemOnLayers,
  isProtectedTag,
  moveLayerOrder,
  parseCltmLibArchive,
  parseProject,
  pushHistory,
  redoHistory,
  removeTagFromStudio,
  removeWardrobeItem,
  reorderLayerByIds,
  resolveItemForGender,
  serializeProject,
  switchLayersMannequinGender,
  toggleWardrobeItemTag,
  undoHistory,
} from './utils/studioLogic';
import {
  exportCanvasAsPng,
  renderMoodboardCanvas,
  renderOutfitComposition,
  triggerDownloadBlob,
} from './utils/canvasExport';
import { CanvasStage } from './components/CanvasStage';
import { SidebarWardrobe } from './components/SidebarWardrobe';
import { SidebarInspector } from './components/SidebarInspector';
import { CreatorModal } from './components/CreatorModal';

type HeaderMenuKey =
  | 'file'
  | 'edit'
  | 'view'
  | 'wardrobe'
  | 'tools'
  | 'export'
  | 'help'
  | null;

function loadInitialTags(): string[] {
  try {
    const saved = window.localStorage.getItem('clothmaker_tags_v2');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        const clean = parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
        // Guarantee protected tags always exist at the front
        const merged = [...PROTECTED_TAGS, ...clean.filter((t) => !isProtectedTag(t))];
        return merged;
      }
    }
  } catch {
    // Ignore storage restrictions
  }
  return [...WARDROBE_TAGS];
}

export default function App() {
  const [mannequinGender, setMannequinGender] = useState<MannequinGender>('male');
  const initialSetup = useMemo(() => createInitialLayers('male'), []);

  const [projectName, setProjectName] = useState('Untitled_Outfit_01.cltm');
  const mannequinName = getMannequinName(mannequinGender);

  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>(STARTER_WARDROBE);
  const [packs, setPacks] = useState<CltmPack[]>([STARTER_PACK]);
  const [selectedPackId, setSelectedPackId] = useState<string>('all');

  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: initialSetup.layers,
    future: [],
  });
  const [selectedLayerId, setSelectedLayerId] = useState<string | null>(
    initialSetup.selectedLayerId
  );

  const liveSnapshotRef = useRef<StudioLayer[] | null>(null);

  // Wardrobe filters & editable tags (all deletable except Все, Мужчина, Женщина)
  const [searchQuery, setSearchQuery] = useState('');
  const [equipMode, setEquipMode] = useState<EquipMode>('replace');
  const [activeSlot, setActiveSlot] = useState<BodySlot | 'all'>('all');
  const [activeTag, setActiveTag] = useState<WardrobeTag>('Все');
  const [availableTags, setAvailableTags] = useState<string[]>(loadInitialTags);

  // View settings
  const [silhouetteMode, setSilhouetteMode] = useState(false);
  const [flipView, setFlipView] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [bgMode, setBgMode] = useState<CanvasBgMode>('checkered');
  const [showSidebars, setShowSidebars] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('layers');

  // Menus, modals, toast
  const [openMenu, setOpenMenu] = useState<HeaderMenuKey>(null);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [exeExportOpen, setExeExportOpen] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const projectInputRef = useRef<HTMLInputElement | null>(null);
  const libInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const layers = history.present;

  const notify = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const commitLayers = useCallback((nextLayers: StudioLayer[]) => {
    liveSnapshotRef.current = null;
    setHistory((h) => pushHistory(h, nextLayers));
  }, []);

  const handleUndo = useCallback(() => {
    liveSnapshotRef.current = null;
    setHistory((h) => {
      if (h.past.length === 0) return h;
      const prev = undoHistory(h);
      const base = prev.present.find((l) => l.isBase);
      if (base?.appliedGender) setMannequinGender(base.appliedGender);
      return prev;
    });
  }, []);

  const handleRedo = useCallback(() => {
    liveSnapshotRef.current = null;
    setHistory((h) => {
      if (h.future.length === 0) return h;
      const next = redoHistory(h);
      const base = next.present.find((l) => l.isBase);
      if (base?.appliedGender) setMannequinGender(base.appliedGender);
      return next;
    });
  }, []);

  // Switch mannequin gender (Male <-> Female) & auto-adapt all equipped dual-variant garments
  const handleChangeMannequinGender = useCallback(
    (nextGender: MannequinGender) => {
      if (nextGender === mannequinGender) return;
      const nextBase = getBaseMannequinLayer(nextGender);
      const adaptedLayers = switchLayersMannequinGender(layers, wardrobe, nextGender, nextBase);
      setMannequinGender(nextGender);
      commitLayers(adaptedLayers);
      notify(
        nextGender === 'female'
          ? 'Модель переключена: Женщина (одежда адаптирована)'
          : 'Модель переключена: Мужчина (одежда адаптирована)'
      );
    },
    [mannequinGender, layers, wardrobe, commitLayers, notify]
  );

  // Live update during dragging/sliders without flooding history
  const handleUpdateLayerLive = useCallback(
    (id: string, patch: Partial<StudioLayer>) => {
      setHistory((h) => {
        if (!liveSnapshotRef.current) {
          liveSnapshotRef.current = h.present;
        }
        const nextPresent = h.present.map((l) =>
          l.id === id ? { ...l, ...patch } : l
        );
        return { ...h, present: nextPresent };
      });
    },
    []
  );

  const handleCommitLiveHistory = useCallback(() => {
    setHistory((h) => {
      const snap = liveSnapshotRef.current;
      if (!snap) return h;
      liveSnapshotRef.current = null;
      return {
        past: [...h.past, snap].slice(-40),
        present: h.present,
        future: [],
      };
    });
  }, []);

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<StudioLayer>, commit = true) => {
      if (!commit) {
        handleUpdateLayerLive(id, patch);
        return;
      }
      setHistory((h) => {
        const snap = liveSnapshotRef.current ?? h.present;
        liveSnapshotRef.current = null;
        const nextPresent =
          Object.keys(patch).length > 0
            ? h.present.map((l) => (l.id === id ? { ...l, ...patch } : l))
            : h.present;
        return {
          past: [...h.past, snap].slice(-40),
          present: nextPresent,
          future: [],
        };
      });
    },
    [handleUpdateLayerLive]
  );

  // Equip item from Wardrobe — automatically picks the variant matching active mannequinGender
  const handleEquipItem = useCallback(
    (item: WardrobeItem) => {
      const result = equipItemOnLayers(layers, item, equipMode, undefined, mannequinGender);
      commitLayers(result.layers);
      setSelectedLayerId(result.selectedLayerId);
    },
    [layers, equipMode, mannequinGender, commitLayers]
  );

  const handleToggleVisibility = useCallback(
    (id: string) => {
      commitLayers(layers.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
    },
    [layers, commitLayers]
  );

  const handleToggleLock = useCallback(
    (id: string) => {
      commitLayers(
        layers.map((l) => (l.id === id && !l.isBase ? { ...l, locked: !l.locked } : l))
      );
    },
    [layers, commitLayers]
  );

  const handleDeleteLayer = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      const res = deleteLayerFromStack(layers, id);
      if (res.layers === layers) return;
      commitLayers(res.layers);
      setSelectedLayerId((current) => (current === id ? res.selectedLayerId : current));
      if (target) notify(`Слой «${target.name}» удалён`);
    },
    [layers, commitLayers, notify]
  );

  // Persist tag list locally
  useEffect(() => {
    try {
      window.localStorage.setItem('clothmaker_tags_v2', JSON.stringify(availableTags));
    } catch {
      // Ignore storage access errors
    }
  }, [availableTags]);

  const handleAddCustomTag = useCallback(
    (rawTag: string) => {
      const res = addCustomTag(availableTags, rawTag);
      if (!res.added) {
        notify('Тег пустой, защищённый или уже существует');
        return;
      }
      setAvailableTags(res.tags);
      notify(`Создан тег «${res.added}»`);
    },
    [availableTags, notify]
  );

  const handleRemoveTag = useCallback(
    (tag: string) => {
      const res = removeTagFromStudio(availableTags, wardrobe, tag);
      if (!res.removed) {
        notify('Системные теги «Все», «Мужчина» и «Женщина» нельзя удалить');
        return;
      }
      setAvailableTags(res.availableTags);
      setWardrobe(res.wardrobe);
      if (activeTag === tag) setActiveTag('Все');
      notify(`Тег «${tag}» удалён`);
    },
    [availableTags, wardrobe, activeTag, notify]
  );

  const handleToggleItemTag = useCallback(
    (itemId: string, tag: string) => {
      setWardrobe((prev) => toggleWardrobeItemTag(prev, itemId, tag));
    },
    []
  );

  const handleDeleteWardrobeItem = useCallback(
    (itemId: string) => {
      const res = removeWardrobeItem(wardrobe, packs, itemId);
      if (!res.removedItem) return;
      setWardrobe(res.wardrobe);
      setPacks(res.packs);
      notify(`Вещь «${res.removedItem.name}» удалена из гардероба`);
    },
    [wardrobe, packs, notify]
  );

  const handleRestoreStarterWardrobe = useCallback(() => {
    setWardrobe((prev) => {
      const existingIds = new Set(prev.map((w) => w.id));
      const missing = STARTER_WARDROBE.filter((w) => !existingIds.has(w.id));
      const merged = [...prev, ...missing];
      setPacks((prevPacks) =>
        prevPacks.map((p) => ({
          ...p,
          itemCount: merged.filter((w) => w.packId === p.id).length,
        }))
      );
      return merged;
    });
    setAvailableTags((prev) => {
      const missingTags = WARDROBE_TAGS.filter((t) => !prev.includes(t));
      return missingTags.length ? [...prev, ...missingTags] : prev;
    });
    notify('Базовый гардероб и стартовые теги восстановлены');
  }, [notify]);

  const handleDuplicateLayer = useCallback(
    (id: string) => {
      const res = duplicateLayerInStack(layers, id);
      commitLayers(res.layers);
      setSelectedLayerId(res.selectedLayerId);
    },
    [layers, commitLayers]
  );

  const handleMoveLayer = useCallback(
    (id: string, direction: 'up' | 'down') => {
      const next = moveLayerOrder(layers, id, direction);
      if (next !== layers) commitLayers(next);
    },
    [layers, commitLayers]
  );

  const handleReorderLayers = useCallback(
    (sourceId: string, targetId: string) => {
      const next = reorderLayerByIds(layers, sourceId, targetId);
      if (next !== layers) commitLayers(next);
    },
    [layers, commitLayers]
  );

  const handleResetTransform = useCallback(
    (id: string) => {
      const target = layers.find((l) => l.id === id);
      if (!target || target.isBase) return;
      const sourceItem = wardrobe.find((w) => w.id === target.itemId);
      const resolved = sourceItem ? resolveItemForGender(sourceItem, mannequinGender) : null;
      commitLayers(
        layers.map((l) =>
          l.id === id
            ? {
                ...l,
                x: resolved?.defaultX ?? l.x,
                y: resolved?.defaultY ?? l.y,
                scale: 100,
                rotation: 0,
                opacity: 100,
                flipX: false,
                flipY: false,
              }
            : l
        )
      );
      notify(`Трансформация «${target.name}» сброшена`);
    },
    [layers, wardrobe, mannequinGender, commitLayers, notify]
  );

  const handleRandomize = useCallback(() => {
    const base = layers.find((l) => l.isBase) ?? getBaseMannequinLayer(mannequinGender);
    const res = buildRandomOutfit(wardrobe, base, Math.random, mannequinGender);
    commitLayers(res.layers);
    setSelectedLayerId(res.selectedLayerId);
    notify('Собран случайный образ из гардероба');
  }, [layers, wardrobe, mannequinGender, commitLayers, notify]);

  const handleResetOutfit = useCallback(() => {
    const fresh = createInitialLayers(mannequinGender);
    commitLayers(fresh.layers);
    setSelectedLayerId(fresh.selectedLayerId);
    notify('Образ сброшен к базовому стартовому набору');
  }, [mannequinGender, commitLayers, notify]);

  const handleClearClothing = useCallback(() => {
    const base = layers.find((l) => l.isBase) ?? getBaseMannequinLayer(mannequinGender);
    commitLayers([{ ...base }]);
    setSelectedLayerId(null);
    notify('Все слои одежды очищены');
  }, [layers, mannequinGender, commitLayers, notify]);

  // Save .CltMProj
  const handleSaveProject = useCallback(() => {
    const payload: CltmProjectFile = {
      format: 'CltMProj',
      version: '1.0.4',
      projectName,
      mannequinName,
      mannequinGender,
      savedAt: new Date().toISOString(),
      layers,
      selectedLayerId,
      viewSettings: {
        silhouetteMode,
        flipView,
        showGrid,
        bgMode,
      },
    };
    const json = serializeProject(payload);
    const blob = new Blob([json], { type: 'application/json' });
    const baseName = projectName.replace(/\.(cltm|CltMProj)$/i, '');
    triggerDownloadBlob(blob, `${baseName}.CltMProj`);
    notify(`Проект сохранён: ${baseName}.CltMProj`);
  }, [
    projectName,
    mannequinName,
    mannequinGender,
    layers,
    selectedLayerId,
    silhouetteMode,
    flipView,
    showGrid,
    bgMode,
    notify,
  ]);

  // Load .CltMProj
  const handleLoadProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseProject(text);
      setProjectName(parsed.projectName || file.name);
      if (parsed.mannequinGender === 'male' || parsed.mannequinGender === 'female') {
        setMannequinGender(parsed.mannequinGender);
      }
      commitLayers(parsed.layers);
      setSelectedLayerId(parsed.selectedLayerId ?? null);
      if (parsed.viewSettings) {
        setSilhouetteMode(Boolean(parsed.viewSettings.silhouetteMode));
        setFlipView(Boolean(parsed.viewSettings.flipView));
        setShowGrid(Boolean(parsed.viewSettings.showGrid));
        setBgMode(parsed.viewSettings.bgMode || 'checkered');
      }
      notify(`Проект «${parsed.projectName}» загружен`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Ошибка чтения .CltMProj');
    }
    e.target.value = '';
  };

  const pluralAssets = (n: number) => {
    const mod10 = n % 10;
    const mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return `${n} ассет`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${n} ассета`;
    return `${n} ассетов`;
  };

  // Import .CltMLib via JSZip
  const handleImportCltmLib = useCallback(
    async (file: File) => {
      try {
        const { pack, items } = await parseCltmLibArchive(file);
        setPacks((prev) => [...prev.filter((p) => p.id !== pack.id), pack]);
        setWardrobe((prev) => [
          ...items,
          ...prev.filter((w) => !items.some((ni) => ni.id === w.id)),
        ]);
        setSelectedPackId(pack.id);
        notify(`Библиотека «${pack.name}» импортирована (${pluralAssets(items.length)})`);
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Не удалось открыть .CltMLib');
      }
    },
    [notify]
  );

  const handleInstallCreatedPack = useCallback(
    (pack: CltmPack, items: WardrobeItem[]) => {
      setPacks((prev) => [...prev, pack]);
      setWardrobe((prev) => [...items, ...prev]);
      setSelectedPackId(pack.id);
      notify(`Пак «${pack.name}» установлен в гардероб (${pluralAssets(items.length)})`);
    },
    [notify]
  );

  // Active references for currently equipped visible items
  const activeReferences = useMemo<ReferenceItem[]>(() => {
    const refs: ReferenceItem[] = [];
    const seen = new Set<string>();
    for (const layer of layers) {
      if (layer.isBase || !layer.visible) continue;
      const item = wardrobe.find((w) => w.id === layer.itemId);
      if (!item) continue;
      for (const ref of item.references) {
        if (!seen.has(ref.id)) {
          seen.add(ref.id);
          refs.push(ref);
        }
      }
    }
    return refs;
  }, [layers, wardrobe]);

  // PNG Exports
  const handleExportOutfitPng = useCallback(async () => {
    setExportDropdownOpen(false);
    setOpenMenu(null);
    try {
      const canvas = await renderOutfitComposition(layers, {
        silhouetteMode,
        flipView,
        background: null,
      });
      const base = projectName.replace(/\.[^.]+$/, '');
      await exportCanvasAsPng(canvas, `${base}_2000x3000.png`);
      notify('Образ экспортирован в PNG (2000×3000 px, прозрачный фон)');
    } catch {
      notify('Ошибка экспорта PNG');
    }
  }, [layers, silhouetteMode, flipView, projectName, notify]);

  const handleExportMoodboardPng = useCallback(async () => {
    setExportDropdownOpen(false);
    setOpenMenu(null);
    try {
      const canvas = await renderMoodboardCanvas(layers, activeReferences, projectName);
      const base = projectName.replace(/\.[^.]+$/, '');
      await exportCanvasAsPng(canvas, `${base}_Moodboard.png`);
      notify('Moodboard PNG экспортирован (образ + палитра + референсы)');
    } catch {
      notify('Ошибка экспорта Moodboard PNG');
    }
  }, [layers, activeReferences, projectName, notify]);

  const handleExportMannequinPng = useCallback(async () => {
    setExportDropdownOpen(false);
    setOpenMenu(null);
    try {
      const canvas = await renderOutfitComposition(layers, {
        onlyBase: true,
        background: null,
      });
      await exportCanvasAsPng(canvas, `${mannequinName}_2000x3000.png`);
      notify(`Шаблон манекена ${mannequinName} PNG (2000×3000 px) сохранён`);
    } catch {
      notify('Ошибка экспорта шаблона манекена');
    }
  }, [layers, mannequinName, notify]);

  // Global Hotkeys (Ctrl+Z, Ctrl+Y, Delete/Backspace, Tab, S, Arrow keys, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setOpenMenu(null);
        setExportDropdownOpen(false);
        setHelpOpen(false);
        setExeExportOpen(false);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !isInput) {
        const lower = e.key.toLowerCase();
        if (lower === 'z' && !e.shiftKey) {
          e.preventDefault();
          handleUndo();
          return;
        }
        if (lower === 'y' || (lower === 'z' && e.shiftKey)) {
          e.preventDefault();
          handleRedo();
          return;
        }
        if (lower === 's') {
          e.preventDefault();
          handleSaveProject();
          return;
        }
      }

      if (isInput || creatorOpen || exeExportOpen) return;

      if (e.key === 'Delete' || e.key === 'Backspace') {
        const active = layers.find((l) => l.id === selectedLayerId);
        if (active && !active.isBase && !active.locked) {
          e.preventDefault();
          handleDeleteLayer(active.id);
          return;
        }
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        setShowSidebars((s) => !s);
        return;
      }

      if (e.key.toLowerCase() === 's' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        setSilhouetteMode((v) => !v);
        return;
      }

      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        const active = layers.find((l) => l.id === selectedLayerId);
        if (!active || active.isBase || active.locked) return;
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        handleUpdateLayer(active.id, { x: active.x + dx, y: active.y + dy }, true);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleSaveProject,
    handleDeleteLayer,
    layers,
    selectedLayerId,
    handleUpdateLayer,
    creatorOpen,
    exeExportOpen,
  ]);

  const equippedItemIds = useMemo(() => {
    return new Set(layers.filter((l) => !l.isBase && l.visible).map((l) => l.itemId));
  }, [layers]);

  const selectedItemId = useMemo(() => {
    const active = layers.find((l) => l.id === selectedLayerId);
    return active && !active.isBase ? active.itemId : null;
  }, [layers, selectedLayerId]);

  const menuDefs: {
    key: Exclude<HeaderMenuKey, null>;
    label: string;
    items: { label: string; shortcut?: string; action: () => void }[];
  }[] = [
    {
      key: 'file',
      label: 'Файл',
      items: [
        { label: 'Новый образ (сброс к базовому)', action: handleResetOutfit },
        { label: 'Открыть проект .CltMProj...', action: () => projectInputRef.current?.click() },
        { label: 'Сохранить проект .CltMProj', shortcut: 'Ctrl+S', action: handleSaveProject },
        { label: 'Очистить всю одежду', action: handleClearClothing },
      ],
    },
    {
      key: 'edit',
      label: 'Правка',
      items: [
        { label: 'Отменить', shortcut: 'Ctrl+Z', action: handleUndo },
        { label: 'Повторить', shortcut: 'Ctrl+Y', action: handleRedo },
        {
          label: 'Дублировать выбранный слой',
          action: () => selectedLayerId && handleDuplicateLayer(selectedLayerId),
        },
        {
          label: 'Удалить выбранный слой',
          action: () => selectedLayerId && handleDeleteLayer(selectedLayerId),
        },
      ],
    },
    {
      key: 'view',
      label: 'Вид',
      items: [
        {
          label: mannequinGender === 'male' ? '✓ Манекен: Мужчина' : 'Манекен: Мужчина',
          action: () => handleChangeMannequinGender('male'),
        },
        {
          label: mannequinGender === 'female' ? '✓ Манекен: Женщина' : 'Манекен: Женщина',
          action: () => handleChangeMannequinGender('female'),
        },
        {
          label: silhouetteMode ? 'Выключить силуэт' : 'Включить режим силуэта',
          shortcut: 'S',
          action: () => setSilhouetteMode((v) => !v),
        },
        {
          label: flipView ? 'Обычный вид' : 'Отразить вид по горизонтали',
          action: () => setFlipView((v) => !v),
        },
        {
          label: showGrid ? 'Скрыть сетку пропорций (8 голов)' : 'Показать сетку пропорций (8 голов)',
          action: () => setShowGrid((v) => !v),
        },
        {
          label: showSidebars ? 'Скрыть боковые панели' : 'Показать боковые панели',
          shortcut: 'Tab',
          action: () => setShowSidebars((v) => !v),
        },
      ],
    },
    {
      key: 'wardrobe',
      label: 'Гардероб',
      items: [
        {
          label: 'Режим: Заменить в слоте',
          action: () => {
            setEquipMode('replace');
            notify('Режим гардероба: Заменить');
          },
        },
        {
          label: 'Режим: Наслоить поверх',
          action: () => {
            setEquipMode('stack');
            notify('Режим гардероба: Наслоить');
          },
        },
        { label: 'Импорт библиотеки .CltMLib...', action: () => libInputRef.current?.click() },
        { label: 'Создать новый пак .CltMLib...', action: () => setCreatorOpen(true) },
        { label: 'Восстановить базовый гардероб и теги', action: handleRestoreStarterWardrobe },
      ],
    },
    {
      key: 'tools',
      label: 'Инструменты',
      items: [
        { label: 'Собрать случайный образ', action: handleRandomize },
        {
          label: 'Открыть вкладку «Референсы»',
          action: () => {
            setShowSidebars(true);
            setInspectorTab('references');
          },
        },
        {
          label: 'Сбросить трансформацию слоя',
          action: () => selectedLayerId && handleResetTransform(selectedLayerId),
        },
      ],
    },
    {
      key: 'export',
      label: 'Экспорт',
      items: [
        { label: 'Экспорт образа PNG (2000×3000)', action: handleExportOutfitPng },
        { label: 'Экспорт Moodboard PNG', action: handleExportMoodboardPng },
        { label: 'Шаблон манекена PNG (2000×3000)', action: handleExportMannequinPng },
        { label: 'Сборка приложения Windows (.EXE)...', action: () => setExeExportOpen(true) },
      ],
    },
    {
      key: 'help',
      label: 'Справка',
      items: [
        { label: 'Горячие клавиши и управление', action: () => setHelpOpen(true) },
      ],
    },
  ];

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-[#18181C] text-[#F1F2F6]"
      onClick={() => {
        if (openMenu) setOpenMenu(null);
        if (exportDropdownOpen) setExportDropdownOpen(false);
      }}
    >
      <input
        ref={projectInputRef}
        type="file"
        accept=".cltmproj,.CltMProj,.json"
        onChange={handleLoadProjectFile}
        className="hidden"
      />
      <input
        ref={libInputRef}
        type="file"
        accept=".cltmlib,.CltMLib,.zip"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportCltmLib(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* TOP WINDOW CHROME + MENU & QUICK ACTIONS HEADER */}
      <header className="shrink-0 bg-[#18181C] border-b border-[#2C2C36] select-none z-30">
        <div className="h-7 px-3.5 flex items-center justify-between border-b border-[#24242C]">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F57]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#FEBC2E]" />
            <span className="w-2.5 h-2.5 rounded-full bg-[#28C840]" />
          </div>
          <h1 className="text-[12px] font-semibold tracking-tight text-[#DCE0EB] truncate">
            Clothmaker v1.0.4 — [{projectName}]
          </h1>
          <div className="w-12" aria-hidden="true" />
        </div>

        <div className="h-11 px-3 flex items-center justify-between gap-4 bg-[#1E1E24]">
          <nav aria-label="Главное меню" className="flex items-center gap-1">
            {menuDefs.map((menu) => {
              const isOpen = openMenu === menu.key;
              return (
                <div
                  key={menu.key}
                  className="relative"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => {
                      setExportDropdownOpen(false);
                      setOpenMenu(isOpen ? null : menu.key);
                    }}
                    className={`px-2.5 py-1.5 rounded-md text-[12.5px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isOpen
                        ? 'bg-[#2E2E3A] text-white'
                        : 'text-[#C8CBD8] hover:bg-[#282832] hover:text-white'
                    }`}
                  >
                    {menu.label}
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full mt-1 w-64 rounded-lg bg-[#22222A] border border-[#363645] shadow-2xl py-1 z-40">
                      {menu.items.map((item) => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setOpenMenu(null);
                            item.action();
                          }}
                          className="w-full px-3 py-1.5 text-left text-xs text-[#DCE0EC] hover:bg-[#6366F1] hover:text-white flex items-center justify-between gap-3 transition-colors cursor-pointer"
                        >
                          <span>{item.label}</span>
                          {item.shortcut && (
                            <span className="font-mono text-[10.5px] opacity-75">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-1 bg-[#18181C] p-0.5 rounded-lg border border-[#2E2E3A]">
              <button
                type="button"
                onClick={handleUndo}
                disabled={history.past.length === 0}
                aria-label="Отменить (Ctrl+Z)"
                title="Отменить (Ctrl+Z)"
                className="p-1.5 rounded-md text-[#D0D3DF] hover:bg-[#2B2B36] hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={history.future.length === 0}
                aria-label="Повторить (Ctrl+Y)"
                title="Повторить (Ctrl+Y)"
                className="p-1.5 rounded-md text-[#D0D3DF] hover:bg-[#2B2B36] hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleSaveProject}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#26262D] hover:bg-[#31313D] border border-[#363645] text-xs font-semibold text-[#EFF1F8] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-[#9EA2B5]" />
              <span>Сохранить</span>
            </button>

            <div className="relative">
              <button
                type="button"
                aria-expanded={exportDropdownOpen}
                onClick={() => {
                  setOpenMenu(null);
                  setExportDropdownOpen((o) => !o);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#6366F1] hover:bg-[#7476F8] text-xs font-semibold text-white whitespace-nowrap shrink-0 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Экспорт PNG</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-85" />
              </button>

              {exportDropdownOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 rounded-xl bg-[#22222A] border border-[#363645] shadow-2xl py-1.5 z-40">
                  <button
                    type="button"
                    onClick={handleExportOutfitPng}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#2E2E3B] transition-colors flex items-start gap-2.5 cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-[#8B8DFC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Экспорт образа PNG</div>
                      <div className="text-[11px] text-[#9A9EAD]">
                        Манекен + одежда 2000×3000 px на прозрачном фоне
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMoodboardPng}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#2E2E3B] transition-colors flex items-start gap-2.5 cursor-pointer"
                  >
                    <LayoutGrid className="w-4 h-4 text-[#8B8DFC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Экспорт Moodboard PNG</div>
                      <div className="text-[11px] text-[#9A9EAD]">
                        Образ слева, палитра внизу, сетка фото-референсов справа
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMannequinPng}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#2E2E3B] transition-colors flex items-start gap-2.5 cursor-pointer"
                  >
                    <UserRound className="w-4 h-4 text-[#8B8DFC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Шаблон манекена PNG</div>
                      <div className="text-[11px] text-[#9A9EAD]">
                        Чистый манекен {mannequinName} 2000×3000 px для художников
                      </div>
                    </div>
                  </button>
                  <div className="my-1 border-t border-[#323240]" />
                  <button
                    type="button"
                    onClick={() => {
                      setExportDropdownOpen(false);
                      setExeExportOpen(true);
                    }}
                    className="w-full px-3.5 py-2 text-left hover:bg-[#2E2E3B] transition-colors flex items-start gap-2.5 cursor-pointer"
                  >
                    <MonitorDown className="w-4 h-4 text-[#8B8DFC] mt-0.5 shrink-0" />
                    <div>
                      <div className="text-xs font-semibold text-white">Сборка Windows (.EXE)</div>
                      <div className="text-[11px] text-[#9A9EAD]">
                        Конфигурация Electron + NSIS / Portable EXE готова
                      </div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCreatorOpen(true)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#26262D] hover:bg-[#323240] border border-[#3A3A4A] text-xs font-semibold text-[#E8EAF4] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <PackagePlus className="w-3.5 h-3.5 text-[#8B8DFC]" />
              <span>+ Создать пак</span>
            </button>
          </div>
        </div>
      </header>

      {/* THREE-COLUMN STUDIO WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {showSidebars && (
          <SidebarWardrobe
            items={wardrobe}
            packs={packs}
            mannequinGender={mannequinGender}
            selectedPackId={selectedPackId}
            onSelectPack={setSelectedPackId}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            equipMode={equipMode}
            onEquipModeChange={setEquipMode}
            activeSlot={activeSlot}
            onActiveSlotChange={setActiveSlot}
            activeTag={activeTag}
            onActiveTagChange={setActiveTag}
            availableTags={availableTags}
            onAddCustomTag={handleAddCustomTag}
            onRemoveTag={handleRemoveTag}
            onToggleItemTag={handleToggleItemTag}
            onDeleteWardrobeItem={handleDeleteWardrobeItem}
            equippedItemIds={equippedItemIds}
            selectedItemId={selectedItemId}
            onEquipItem={handleEquipItem}
            onImportCltmLib={handleImportCltmLib}
          />
        )}

        <CanvasStage
          layers={layers}
          selectedLayerId={selectedLayerId}
          mannequinName={mannequinName}
          mannequinGender={mannequinGender}
          onChangeMannequinGender={handleChangeMannequinGender}
          silhouetteMode={silhouetteMode}
          flipView={flipView}
          showGrid={showGrid}
          bgMode={bgMode}
          onSelectLayer={setSelectedLayerId}
          onDeleteLayer={handleDeleteLayer}
          onUpdateLayerLive={handleUpdateLayerLive}
          onCommitHistory={handleCommitLiveHistory}
          onToggleSilhouette={() => setSilhouetteMode((v) => !v)}
          onToggleFlipView={() => setFlipView((v) => !v)}
          onToggleGrid={() => setShowGrid((v) => !v)}
          onRandomize={handleRandomize}
          onCycleBgMode={() =>
            setBgMode((cur) =>
              cur === 'checkered'
                ? 'gray'
                : cur === 'gray'
                ? 'dark'
                : cur === 'dark'
                ? 'white'
                : 'checkered'
            )
          }
          onSetBgMode={setBgMode}
        />

        {showSidebars && (
          <SidebarInspector
            activeTab={inspectorTab}
            onTabChange={setInspectorTab}
            layers={layers}
            selectedLayerId={selectedLayerId}
            activeReferences={activeReferences}
            onSelectLayer={setSelectedLayerId}
            onToggleVisibility={handleToggleVisibility}
            onToggleLock={handleToggleLock}
            onDeleteLayer={handleDeleteLayer}
            onDuplicateLayer={handleDuplicateLayer}
            onMoveLayer={handleMoveLayer}
            onReorderLayers={handleReorderLayers}
            onUpdateLayer={handleUpdateLayer}
            onResetTransform={handleResetTransform}
            onNotify={notify}
          />
        )}

        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-lg bg-[#22222B]/95 border border-[#434568] shadow-xl text-xs font-medium text-white pointer-events-none"
          >
            {toast}
          </div>
        )}
      </div>

      <CreatorModal
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        availableTags={availableTags}
        onInstallPack={handleInstallCreatedPack}
        onNotify={notify}
      />

      {exeExportOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Сборка Windows EXE"
          onClick={() => setExeExportOpen(false)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[#1E1E24] border border-[#353545] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2D2D38] bg-[#18181C]">
              <div className="flex items-center gap-2">
                <MonitorDown className="w-4 h-4 text-[#8B8DFC]" />
                <h2 className="text-xs font-semibold text-white">
                  Экспорт в Windows (.EXE) — Electron готов
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setExeExportOpen(false)}
                aria-label="Закрыть окно сборки EXE"
                className="p-1 rounded-md hover:bg-[#2C2C38] text-[#C8CBD8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-3.5 text-xs text-[#C8CCD8]">
              <p className="leading-relaxed">
                Проект полностью подготовлен к автономной сборке Windows-приложения: настроены{' '}
                <code className="text-[#E6E8F6]">electron/main.cjs</code>,{' '}
                <code className="text-[#E6E8F6]">electron/preload.cjs</code>,{' '}
                <code className="text-[#E6E8F6]">electron-builder.json</code> и относительные пути
                ассетов в <code className="text-[#E6E8F6]">vite.config.ts</code>.
              </p>

              <div className="space-y-2">
                {[
                  {
                    id: 'install',
                    label: '1. Установить Electron и electron-builder (один раз)',
                    cmd: 'npm install && npm install -D electron electron-builder',
                  },
                  {
                    id: 'nsis',
                    label: '2. Собрать NSIS-установщик + Portable .EXE',
                    cmd: 'npm run build:exe',
                  },
                  {
                    id: 'portable',
                    label: 'Или только переносимый .EXE без установки',
                    cmd: 'npm run build:exe:portable',
                  },
                ].map((step) => (
                  <div
                    key={step.id}
                    className="rounded-lg bg-[#18181C] border border-[#2F2F3B] p-2.5 space-y-1.5"
                  >
                    <div className="text-[11px] text-[#9EA2B5]">{step.label}</div>
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-[11.5px] text-[#E6E8F6] break-all">{step.cmd}</code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(step.cmd).catch(() => {});
                          setCopiedCmd(step.id);
                          notify('Команда скопирована в буфер');
                          setTimeout(() => setCopiedCmd((cur) => (cur === step.id ? null : cur)), 1600);
                        }}
                        aria-label={`Копировать команду: ${step.cmd}`}
                        className="p-1.5 rounded bg-[#262630] hover:bg-[#343442] text-[#D8DCE8] shrink-0 cursor-pointer"
                      >
                        {copiedCmd === step.id ? (
                          <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-[#8E92A4]">
                Готовые файлы появятся в папке <code className="text-[#D2D6E4]">release/</code>. Подробная инструкция сохранена в <code className="text-[#D2D6E4]">DESKTOP_EXE_GUIDE.md</code>.
              </p>
            </div>
          </div>
        </div>
      )}

      {helpOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Горячие клавиши Clothmaker"
          onClick={() => setHelpOpen(false)}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#1E1E24] border border-[#353545] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#2D2D38] bg-[#18181C]">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#8B8DFC]" />
                <h2 className="text-xs font-semibold text-white">Горячие клавиши студии</h2>
              </div>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                aria-label="Закрыть справку"
                className="p-1 rounded-md hover:bg-[#2C2C38] text-[#C8CBD8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-2 text-xs">
              {[
                ['Ctrl + Z / Ctrl + Y', 'Отменить / Повторить действие'],
                ['Delete / Backspace', 'Быстро удалить выбранный слой'],
                ['Space + перетаскивание', 'Панорамирование холста (или СКМ)'],
                ['Колесо мыши', 'Масштабирование (Zoom) холста'],
                ['Tab', 'Скрыть / показать боковые панели'],
                ['S', 'Включить / выключить режим силуэта'],
                ['Стрелки / Shift + Стрелки', 'Сдвиг активного слоя на 1px / 10px'],
                ['Ctrl + S', 'Сохранить проект в .CltMProj'],
              ].map(([keyLabel, desc]) => (
                <div
                  key={keyLabel}
                  className="flex items-center justify-between gap-4 py-1.5 border-b border-[#2A2A35] last:border-0"
                >
                  <kbd className="font-mono text-[11px] px-2 py-0.5 rounded bg-[#26262F] border border-[#3A3A48] text-[#DCE0F4]">
                    {keyLabel}
                  </kbd>
                  <span className="text-[#AEB2C2] text-right">{desc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
