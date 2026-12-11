import React, { useState } from 'react';
import {
  CheckCircle2,
  Crop,
  Download,
  ImagePlus,
  PackagePlus,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BODY_SLOTS,
  BodySlot,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CltmPack,
  GarmentGenderVariant,
  MannequinGender,
  WARDROBE_TAGS,
  WardrobeItem,
} from '../types';
import {
  buildCltmLibArchive,
  computeOpaqueBounds,
  isProtectedTag,
  normalizeHex,
} from '../utils/studioLogic';
import { triggerDownloadBlob } from '../utils/canvasExport';
import { GarmentThumb } from './GarmentThumb';

interface CreatorModalProps {
  open: boolean;
  onClose: () => void;
  availableTags: string[];
  onInstallPack: (pack: CltmPack, items: WardrobeItem[]) => void;
  onNotify: (msg: string) => void;
}

type CreatorGenderMode = 'male' | 'female' | 'both';

interface CroppedResult {
  dataUrl: string;
  offsetX: number;
  offsetY: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  wasAutoCropped: boolean;
}

interface VariantUploadState {
  fill: CroppedResult | null;
  line: CroppedResult | null;
}

/**
 * Loads an image file, scans RGBA pixels for opaque bounding box,
 * crops transparent margins, and maps offsets to the 2000×3000 artboard.
 */
async function loadAndAutoCropFile(file: File): Promise<CroppedResult> {
  const rawUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Не удалось прочитать файл'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Некорректное изображение'));
    el.src = rawUrl;
  });

  const origW = img.naturalWidth || 800;
  const origH = img.naturalHeight || 800;

  const scanCanvas = document.createElement('canvas');
  scanCanvas.width = origW;
  scanCanvas.height = origH;
  const sctx = scanCanvas.getContext('2d');
  if (!sctx) {
    return {
      dataUrl: rawUrl,
      offsetX: Math.round((CANVAS_WIDTH - origW) / 2),
      offsetY: Math.round((CANVAS_HEIGHT - origH) / 2),
      width: origW,
      height: origH,
      originalWidth: origW,
      originalHeight: origH,
      wasAutoCropped: false,
    };
  }

  sctx.drawImage(img, 0, 0);
  const imgData = sctx.getImageData(0, 0, origW, origH);
  const bounds = computeOpaqueBounds(imgData.data, origW, origH, 8);

  if (bounds.empty) {
    throw new Error('Изображение полностью прозрачное');
  }

  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = bounds.width;
  cropCanvas.height = bounds.height;
  const cctx = cropCanvas.getContext('2d');
  cctx?.drawImage(
    scanCanvas,
    bounds.x,
    bounds.y,
    bounds.width,
    bounds.height,
    0,
    0,
    bounds.width,
    bounds.height
  );

  const isFullTemplate = origW === CANVAS_WIDTH && origH === CANVAS_HEIGHT;
  const offsetX = isFullTemplate
    ? bounds.x
    : Math.round((CANVAS_WIDTH - bounds.width) / 2);
  const offsetY = isFullTemplate ? bounds.y : 700;

  const wasAutoCropped = bounds.width < origW || bounds.height < origH;

  return {
    dataUrl: cropCanvas.toDataURL('image/png'),
    offsetX,
    offsetY,
    width: bounds.width,
    height: bounds.height,
    originalWidth: origW,
    originalHeight: origH,
    wasAutoCropped,
  };
}

function generateSampleCloakForGender(gender: MannequinGender): VariantUploadState {
  const isF = gender === 'female';
  const neckHalf = isF ? 120 : 148;
  const shoulderHalf = isF ? 260 : 315;
  const hemHalf = isF ? 360 : 415;

  const fillCanvas = document.createElement('canvas');
  fillCanvas.width = CANVAS_WIDTH;
  fillCanvas.height = CANVAS_HEIGHT;
  const fctx = fillCanvas.getContext('2d')!;
  fctx.fillStyle = '#FFFFFF';
  fctx.beginPath();
  fctx.moveTo(1000 - neckHalf, 675);
  fctx.quadraticCurveTo(1000, 725, 1000 + neckHalf, 675);
  fctx.lineTo(1000 + shoulderHalf, 765);
  fctx.lineTo(1000 + hemHalf, 1780);
  fctx.quadraticCurveTo(1000, 1890, 1000 - hemHalf, 1780);
  fctx.lineTo(1000 - shoulderHalf, 765);
  fctx.closePath();
  fctx.fill();

  const lineCanvas = document.createElement('canvas');
  lineCanvas.width = CANVAS_WIDTH;
  lineCanvas.height = CANVAS_HEIGHT;
  const lctx = lineCanvas.getContext('2d')!;
  lctx.strokeStyle = '#181B22';
  lctx.lineWidth = 8;
  lctx.lineJoin = 'round';
  lctx.beginPath();
  lctx.moveTo(1000 - neckHalf, 675);
  lctx.quadraticCurveTo(1000, 725, 1000 + neckHalf, 675);
  lctx.lineTo(1000 + shoulderHalf, 765);
  lctx.lineTo(1000 + hemHalf, 1780);
  lctx.quadraticCurveTo(1000, 1890, 1000 - hemHalf, 1780);
  lctx.lineTo(1000 - shoulderHalf, 765);
  lctx.closePath();
  lctx.stroke();

  lctx.lineWidth = 4.5;
  lctx.beginPath();
  lctx.moveTo(1000 - neckHalf + 10, 760);
  lctx.quadraticCurveTo(1000 - shoulderHalf + 90, 1280, 1000 - hemHalf + 145, 1795);
  lctx.moveTo(1000 + neckHalf - 10, 760);
  lctx.quadraticCurveTo(1000 + shoulderHalf - 90, 1280, 1000 + hemHalf - 145, 1795);
  lctx.stroke();

  const cropFromCanvas = (src: HTMLCanvasElement): CroppedResult => {
    const ctx = src.getContext('2d')!;
    const imgData = ctx.getImageData(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    const b = computeOpaqueBounds(imgData.data, CANVAS_WIDTH, CANVAS_HEIGHT, 8);
    const out = document.createElement('canvas');
    out.width = b.width;
    out.height = b.height;
    out.getContext('2d')!.drawImage(src, b.x, b.y, b.width, b.height, 0, 0, b.width, b.height);
    return {
      dataUrl: out.toDataURL('image/png'),
      offsetX: b.x,
      offsetY: b.y,
      width: b.width,
      height: b.height,
      originalWidth: CANVAS_WIDTH,
      originalHeight: CANVAS_HEIGHT,
      wasAutoCropped: true,
    };
  };

  return {
    fill: cropFromCanvas(fillCanvas),
    line: cropFromCanvas(lineCanvas),
  };
}

export const CreatorModal: React.FC<CreatorModalProps> = ({
  open,
  onClose,
  availableTags,
  onInstallPack,
  onNotify,
}) => {
  const [packName, setPackName] = useState('My Custom Street Pack');
  const [packAuthor, setPackAuthor] = useState('Artist Studio');
  const [packDesc, setPackDesc] = useState('Пользовательский набор ассетов для Base_Male_v1 и Base_Female_v1');

  const [itemName, setItemName] = useState('');
  const [itemSlot, setItemSlot] = useState<BodySlot>('torso');
  const [itemTag, setItemTag] = useState<string>('Стритвир');
  const [genderMode, setGenderMode] = useState<CreatorGenderMode>('both');
  const [activeEditGender, setActiveEditGender] = useState<MannequinGender>('male');
  const [itemColor, setItemColor] = useState('#5B7C99');
  const [refCaption, setRefCaption] = useState('Фактура ткани и швы');
  const [refMaterial, setRefMaterial] = useState('Плотный хлопок');

  const [maleUpload, setMaleUpload] = useState<VariantUploadState>({ fill: null, line: null });
  const [femaleUpload, setFemaleUpload] = useState<VariantUploadState>({ fill: null, line: null });
  const [refImageUrl, setRefImageUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [stagedItems, setStagedItems] = useState<WardrobeItem[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  if (!open) return null;

  const styleTags = (availableTags.length ? availableTags : WARDROBE_TAGS).filter(
    (t) => !isProtectedTag(t)
  );
  const effectiveStyleTag = styleTags.includes(itemTag) ? itemTag : styleTags[0] ?? '';

  const editingGender: MannequinGender =
    genderMode === 'both' ? activeEditGender : genderMode;
  const activeUpload = editingGender === 'male' ? maleUpload : femaleUpload;
  const setActiveUpload = editingGender === 'male' ? setMaleUpload : setFemaleUpload;

  const handleUploadFill = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const res = await loadAndAutoCropFile(file);
      setActiveUpload((prev) => ({ ...prev, fill: res }));
      if (!itemName.trim()) {
        setItemName(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка обработки заливки');
    }
    e.target.value = '';
  };

  const handleUploadLine = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const res = await loadAndAutoCropFile(file);
      setActiveUpload((prev) => ({ ...prev, line: res }));
      if (!itemName.trim()) {
        setItemName(file.name.replace(/\.[^.]+$/, ''));
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка обработки контура');
    }
    e.target.value = '';
  };

  const handleUploadRef = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setRefImageUrl(String(reader.result));
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerateTemplateSample = () => {
    setErrorMsg(null);
    if (genderMode === 'both') {
      setMaleUpload(generateSampleCloakForGender('male'));
      setFemaleUpload(generateSampleCloakForGender('female'));
    } else if (genderMode === 'male') {
      setMaleUpload(generateSampleCloakForGender('male'));
    } else {
      setFemaleUpload(generateSampleCloakForGender('female'));
    }
    setItemName('Плащ кочевника');
    setItemSlot('back');
    if (styleTags.includes('Фэнтези')) setItemTag('Фэнтези');
    setItemColor('#5D495C');
  };

  const buildVariantFromUpload = (u: VariantUploadState): GarmentGenderVariant | null => {
    const geo = u.fill ?? u.line;
    if (!geo) return null;
    return {
      width: geo.width,
      height: geo.height,
      defaultX: geo.offsetX,
      defaultY: geo.offsetY,
      fillSrc: u.fill?.dataUrl ?? u.line!.dataUrl,
      lineSrc: u.line?.dataUrl ?? '',
    };
  };

  const handleAddItemToPack = () => {
    setErrorMsg(null);
    if (!itemName.trim()) {
      setErrorMsg('Введите название предмета одежды');
      return;
    }

    const maleVariant = genderMode === 'male' || genderMode === 'both'
      ? buildVariantFromUpload(maleUpload)
      : null;
    const femaleVariant = genderMode === 'female' || genderMode === 'both'
      ? buildVariantFromUpload(femaleUpload)
      : null;

    if (genderMode === 'both') {
      if (!maleVariant || !femaleVariant) {
        setErrorMsg('Для режима «Оба (М + Ж)» загрузите варианты для мужской и женской моделей');
        return;
      }
    } else if (genderMode === 'male' && !maleVariant) {
      setErrorMsg('Загрузите PNG-слой (заливку или контур) для мужской версии');
      return;
    } else if (genderMode === 'female' && !femaleVariant) {
      setErrorMsg('Загрузите PNG-слой (заливку или контур) для женской версии');
      return;
    }

    const primaryVariant = maleVariant ?? femaleVariant!;
    const genderVariants: Partial<Record<MannequinGender, GarmentGenderVariant>> = {};
    if (maleVariant) genderVariants.male = maleVariant;
    if (femaleVariant) genderVariants.female = femaleVariant;

    const tags: string[] = [];
    if (maleVariant) tags.push('Мужчина');
    if (femaleVariant) tags.push('Женщина');
    if (effectiveStyleTag) tags.push(effectiveStyleTag);

    const itemId = `custom_${Date.now().toString(36)}_${stagedItems.length + 1}`;
    const packId = `pack_${packName.toLowerCase().replace(/[^a-z0-9а-яё]+/gi, '_')}`;

    const newItem: WardrobeItem = {
      id: itemId,
      name: itemName.trim(),
      slot: itemSlot,
      tags,
      packId,
      width: primaryVariant.width,
      height: primaryVariant.height,
      defaultX: primaryVariant.defaultX,
      defaultY: primaryVariant.defaultY,
      defaultColor: normalizeHex(itemColor),
      fillSrc: primaryVariant.fillSrc,
      lineSrc: primaryVariant.lineSrc,
      genderVariants,
      references: refImageUrl
        ? [
            {
              id: `ref_${itemId}`,
              title: itemName.trim(),
              caption: refCaption.trim() || 'Референс материала',
              material: refMaterial.trim() || 'Текстиль',
              imageSrc: refImageUrl,
              itemId,
            },
          ]
        : [],
    };

    setStagedItems((prev) => [...prev, newItem]);
    setItemName('');
    setMaleUpload({ fill: null, line: null });
    setFemaleUpload({ fill: null, line: null });
    setRefImageUrl(null);
    const variantLabel = maleVariant && femaleVariant ? 'М + Ж' : maleVariant ? 'Мужчина' : 'Женщина';
    onNotify(`Ассет «${newItem.name}» (${variantLabel}) добавлен в пак без дублирования`);
  };

  const handleInstallToWardrobe = () => {
    if (stagedItems.length === 0) {
      setErrorMsg('Добавьте хотя бы один предмет в список пака');
      return;
    }
    const packId = `pack_${Date.now().toString(36)}`;
    const normalizedItems = stagedItems.map((it) => ({ ...it, packId }));
    const pack: CltmPack = {
      id: packId,
      name: packName.trim() || 'Custom Pack',
      author: packAuthor.trim() || 'Artist',
      version: '1.0.0',
      description: packDesc.trim(),
      itemCount: normalizedItems.length,
      isBuiltIn: false,
    };
    onInstallPack(pack, normalizedItems);
    onClose();
  };

  const handleExportCltmLib = async () => {
    if (stagedItems.length === 0) {
      setErrorMsg('Добавьте хотя бы один предмет перед сборкой .CltMLib');
      return;
    }
    setIsExporting(true);
    try {
      const packId = `pack_${Date.now().toString(36)}`;
      const bytes = await buildCltmLibArchive({
        packId,
        name: packName.trim() || 'Custom Pack',
        author: packAuthor.trim() || 'Artist',
        description: packDesc.trim(),
        items: stagedItems,
      });
      const blob = new Blob([new Uint8Array(bytes)], { type: 'application/zip' });
      const safeName = (packName.trim() || 'custom_pack').replace(/\s+/g, '_');
      triggerDownloadBlob(blob, `${safeName}.CltMLib`);
      onNotify(`Пак «${safeName}.CltMLib» успешно собран и скачан`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка сборки архива');
    } finally {
      setIsExporting(false);
    }
  };

  const activeGeo = activeUpload.fill ?? activeUpload.line;
  const maleReady = Boolean(maleUpload.fill || maleUpload.line);
  const femaleReady = Boolean(femaleUpload.fill || femaleUpload.line);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Конструктор пака .CltMLib"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[92vh] rounded-2xl bg-[#1E1E24] border border-[#343442] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2F2F3B] bg-[#18181C]">
          <div className="flex items-center gap-2.5">
            <PackagePlus className="w-5 h-5 text-[#7F82FA]" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Создать пак ассетов (.CltMLib)
              </h2>
              <p className="text-[11.5px] text-[#9A9DAA]">
                Укажите мужскую/женскую версию ассета — вещь с обоими вариантами не дублируется в гардеробе
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть конструктор пака"
            className="p-1.5 rounded-lg bg-[#26262D] hover:bg-[#343442] text-[#D0D2DC] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: New Asset Form */}
          <div className="lg:col-span-7 space-y-3.5">
            {/* Pack Metadata */}
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#9EA2B2]">Название пака</span>
                <input
                  type="text"
                  value={packName}
                  onChange={(e) => setPackName(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-xs text-white focus:outline-none focus:border-[#6366F1]"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#9EA2B2]">Автор</span>
                <input
                  type="text"
                  value={packAuthor}
                  onChange={(e) => setPackAuthor(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-xs text-white focus:outline-none focus:border-[#6366F1]"
                />
              </label>
            </div>

            <div className="h-px bg-[#2D2D38]" />

            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#E8EAF2]">Добавить предмет в пак</h3>
              <button
                type="button"
                onClick={handleGenerateTemplateSample}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#282838] hover:bg-[#34344B] border border-[#444668] text-[11px] font-medium text-[#B8BBFF] cursor-pointer"
              >
                <Crop className="w-3 h-3" />
                <span>Тест авто-обрезки 2000×3000</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-[11px] font-medium text-[#9EA2B2]">Название вещи</span>
                <input
                  type="text"
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="Например: Плащ кочевника"
                  className="w-full px-3 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-xs text-white focus:outline-none focus:border-[#6366F1]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#9EA2B2]">Слот</span>
                  <select
                    value={itemSlot}
                    onChange={(e) => setItemSlot(e.target.value as BodySlot)}
                    className="w-full px-2 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-xs text-white focus:outline-none focus:border-[#6366F1]"
                  >
                    {BODY_SLOTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[#9EA2B2]">Стиль-тег</span>
                  <select
                    value={effectiveStyleTag}
                    onChange={(e) => setItemTag(e.target.value)}
                    className="w-full px-2 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-xs text-white focus:outline-none focus:border-[#6366F1]"
                  >
                    {styleTags.length === 0 ? (
                      <option value="">Без доп. тега</option>
                    ) : (
                      styleTags.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))
                    )}
                  </select>
                </label>
              </div>
            </div>

            {/* Creator Gender Target Selector */}
            <div className="p-3 rounded-xl bg-[#18181C] border border-[#2F2F3C] space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-semibold text-[#D6DAE8]">
                  Версия модели (теги Мужчина / Женщина)
                </span>
                <div
                  role="group"
                  aria-label="Выбор версии модели для ассета"
                  className="flex items-center p-0.5 rounded-lg bg-[#23232C] border border-[#343444]"
                >
                  {(
                    [
                      ['male', 'Мужчина'],
                      ['female', 'Женщина'],
                      ['both', 'Оба (М + Ж)'],
                    ] as [CreatorGenderMode, string][]
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setGenderMode(mode);
                        if (mode !== 'both') setActiveEditGender(mode);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        genderMode === mode
                          ? 'bg-[#6366F1] text-white'
                          : 'text-[#A2A6B8] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {genderMode === 'both' && (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setActiveEditGender('male')}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      activeEditGender === 'male'
                        ? 'bg-[#2C2D42] border-[#6366F1] text-white'
                        : 'bg-[#1F1F27] border-[#323240] text-[#A2A6B8] hover:text-white'
                    }`}
                  >
                    <span>Вариант: Мужчина</span>
                    <span className={maleReady ? 'text-[#86EFAC]' : 'text-[#7F8394]'}>
                      {maleReady ? 'Готово' : 'Не загружен'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveEditGender('female')}
                    className={`flex-1 py-1.5 px-2.5 rounded-lg border text-[11px] font-medium flex items-center justify-between transition-colors cursor-pointer ${
                      activeEditGender === 'female'
                        ? 'bg-[#2C2D42] border-[#6366F1] text-white'
                        : 'bg-[#1F1F27] border-[#323240] text-[#A2A6B8] hover:text-white'
                    }`}
                  >
                    <span>Вариант: Женщина</span>
                    <span className={femaleReady ? 'text-[#86EFAC]' : 'text-[#7F8394]'}>
                      {femaleReady ? 'Готово' : 'Не загружен'}
                    </span>
                  </button>
                </div>
              )}

              {/* Dual-Layer Upload Boxes for the currently selected variant */}
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#202028] border border-dashed border-[#3B3B4A] hover:border-[#6366F1] transition-colors cursor-pointer text-center">
                  <Upload className="w-4 h-4 text-[#8B8DFC] mb-1" />
                  <span className="text-[11.5px] font-medium text-[#E4E6EE]">
                    {activeUpload.fill
                      ? `Заливка (${editingGender === 'male' ? 'М' : 'Ж'}) загружена`
                      : `Заливка (${editingGender === 'male' ? 'Мужчина' : 'Женщина'})`}
                  </span>
                  <span className="text-[10px] text-[#888C9E] mt-0.5">
                    {activeUpload.fill
                      ? `${activeUpload.fill.width}×${activeUpload.fill.height} px`
                      : 'PNG/SVG (перекрашивается)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/svg+xml,image/webp"
                    onChange={handleUploadFill}
                    className="hidden"
                  />
                </label>

                <label className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-[#202028] border border-dashed border-[#3B3B4A] hover:border-[#6366F1] transition-colors cursor-pointer text-center">
                  <Upload className="w-4 h-4 text-[#8B8DFC] mb-1" />
                  <span className="text-[11.5px] font-medium text-[#E4E6EE]">
                    {activeUpload.line
                      ? `Контур (${editingGender === 'male' ? 'М' : 'Ж'}) загружен`
                      : `Контур (${editingGender === 'male' ? 'Мужчина' : 'Женщина'})`}
                  </span>
                  <span className="text-[10px] text-[#888C9E] mt-0.5">
                    {activeUpload.line
                      ? `${activeUpload.line.width}×${activeUpload.line.height} px`
                      : 'PNG/SVG (чёрный лайн поверх)'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/svg+xml,image/webp"
                    onChange={handleUploadLine}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Auto-Crop Result Readout */}
            {activeGeo && (
              <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#26262D] border border-[#353545]">
                <div className="w-12 h-12 rounded-lg bg-[#18181C] flex items-center justify-center shrink-0">
                  <GarmentThumb
                    fillSrc={activeUpload.fill?.dataUrl ?? activeUpload.line?.dataUrl ?? ''}
                    lineSrc={activeUpload.line?.dataUrl ?? ''}
                    color={itemColor}
                    size={44}
                  />
                </div>
                <div className="flex-1 min-w-0 text-[11px] space-y-0.5">
                  <div className="flex items-center gap-1.5 text-[#BBF7D0] font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {activeGeo.wasAutoCropped
                        ? `Авто-обрезка (${editingGender === 'male' ? 'Мужчина' : 'Женщина'}) выполнена`
                        : 'Ассет готов к добавлению'}
                    </span>
                  </div>
                  <div className="font-mono text-[#A6AAB9]">
                    offset_x: {activeGeo.offsetX} px · offset_y: {activeGeo.offsetY} px · {activeGeo.width}×{activeGeo.height} px
                  </div>
                </div>
                <label className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="color"
                    value={itemColor}
                    onChange={(e) => setItemColor(e.target.value.toUpperCase())}
                    aria-label="Цвет по умолчанию"
                    className="w-6 h-6 rounded border border-[#454556] bg-transparent cursor-pointer"
                  />
                </label>
              </div>
            )}

            {/* Optional Reference Photo */}
            <div className="grid grid-cols-3 gap-2.5 items-end">
              <label className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-lg bg-[#26262D] hover:bg-[#30303B] border border-[#363645] text-[11px] font-medium text-[#D8DAE4] cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5 text-[#8B8DFC]" />
                <span>{refImageUrl ? 'Фото выбрано' : 'Фото-референс'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadRef}
                  className="hidden"
                />
              </label>
              <input
                type="text"
                value={refCaption}
                onChange={(e) => setRefCaption(e.target.value)}
                placeholder="Подпись (складки, швы)"
                aria-label="Подпись референса"
                className="px-2.5 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-[11.5px] text-white focus:outline-none focus:border-[#6366F1]"
              />
              <input
                type="text"
                value={refMaterial}
                onChange={(e) => setRefMaterial(e.target.value)}
                placeholder="Материал (Деним 14oz)"
                aria-label="Материал референса"
                className="px-2.5 py-1.5 rounded-lg bg-[#18181C] border border-[#32323E] text-[11.5px] text-white focus:outline-none focus:border-[#6366F1]"
              />
            </div>

            {errorMsg && (
              <div role="alert" className="text-xs text-[#FCA5A5] bg-[#3A2228] border border-[#6E323D] rounded-lg px-3 py-2">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={handleAddItemToPack}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#2C2D42] hover:bg-[#383A57] border border-[#4E5180] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Добавить ассет в список пака</span>
            </button>
          </div>

          {/* Right Column: Staged Pack Contents */}
          <div className="lg:col-span-5 flex flex-col rounded-xl bg-[#18181C] border border-[#2F2F3B] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#2B2B36] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E8EAF2]">
                Состав пака ({stagedItems.length})
              </span>
              <span className="font-mono text-[10.5px] text-[#8E92A4]">manifest.json + assets/</span>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2 min-h-[220px]">
              {stagedItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4 py-8 text-[#7F8394]">
                  <PackagePlus className="w-7 h-7 mb-2 opacity-60" />
                  <p className="text-xs font-medium text-[#AEB2C2]">Пак пока пуст</p>
                  <p className="text-[11px] mt-1">
                    Выберите версию (Мужчина, Женщина или Оба), загрузите PNG или нажмите «Тест авто-обрезки 2000×3000».
                  </p>
                </div>
              ) : (
                stagedItems.map((item) => {
                  const hasM = Boolean(item.genderVariants?.male);
                  const hasF = Boolean(item.genderVariants?.female);
                  const badge = hasM && hasF ? 'М/Ж' : hasM ? 'М' : 'Ж';
                  return (
                    <div
                      key={item.id}
                      className="flex items-center gap-2.5 p-2 rounded-lg bg-[#23232A] border border-[#32323E]"
                    >
                      <div className="w-10 h-10 rounded-md bg-[#18181C] flex items-center justify-center shrink-0">
                        <GarmentThumb
                          fillSrc={item.fillSrc}
                          lineSrc={item.lineSrc}
                          color={item.defaultColor}
                          size={36}
                        />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">{item.name}</span>
                          <span className="px-1 py-0.5 rounded bg-[#2E3046] text-[9.5px] font-mono text-[#B7BAFF] shrink-0">
                            {badge}
                          </span>
                        </div>
                        <div className="font-mono text-[10px] text-[#9A9EAD] truncate">
                          {item.slot} · {item.tags.join(', ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedItems((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        aria-label={`Удалить ${item.name} из пака`}
                        className="p-1.5 rounded hover:bg-[#3A282E] text-[#9A9DAA] hover:text-[#FCA5A5] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3 border-t border-[#2B2B36] space-y-2 bg-[#1B1B21]">
              <button
                type="button"
                onClick={handleInstallToWardrobe}
                disabled={stagedItems.length === 0}
                className="w-full py-2 px-3 rounded-lg bg-[#282834] hover:bg-[#333344] disabled:opacity-40 border border-[#3B3B4C] text-xs font-semibold text-[#EFF1F8] transition-colors cursor-pointer"
              >
                Загрузить пак в текущий гардероб
              </button>
              <button
                type="button"
                onClick={handleExportCltmLib}
                disabled={stagedItems.length === 0 || isExporting}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#6366F1] hover:bg-[#7577F7] disabled:opacity-40 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isExporting ? 'Сборка архива...' : 'Собрать и скачать .CltMLib'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
