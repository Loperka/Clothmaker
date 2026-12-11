import JSZip from 'jszip';
import {
  BodySlot,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CltmLibManifest,
  CltmLibManifestVariant,
  CltmPack,
  CltmProjectFile,
  EquipMode,
  GENDER_TAG_MAP,
  GarmentGenderVariant,
  HistoryState,
  MannequinGender,
  OpaqueBounds,
  PROTECTED_TAGS,
  ReferenceItem,
  StudioLayer,
  WardrobeItem,
} from '../types';

export const MAX_HISTORY = 40;

/**
 * Pure bounding-box calculation for opaque pixels in an RGBA Uint8ClampedArray.
 * Used when importing 2000x3000 PNG assets to auto-crop transparent padding
 * and compute offset_x / offset_y.
 */
export function computeOpaqueBounds(
  rgba: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  alphaThreshold = 8
): OpaqueBounds {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * width * 4;
    for (let x = 0; x < width; x++) {
      const alpha = rgba[rowOffset + x * 4 + 3];
      if (alpha >= alphaThreshold) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (maxX < minX || maxY < minY) {
    return { x: 0, y: 0, width: 0, height: 0, empty: true };
  }

  return {
    x: minX,
    y: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    empty: false,
  };
}

/**
 * Normalizes a HEX color string to uppercase #RRGGBB format, or returns fallback.
 */
export function normalizeHex(input: string, fallback = '#5B7C99'): string {
  const cleaned = input.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const expanded = cleaned
      .split('')
      .map((c) => c + c)
      .join('');
    return `#${expanded.toUpperCase()}`;
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return `#${cleaned.toUpperCase()}`;
  }
  return fallback.toUpperCase();
}

/**
 * Checks whether a tag is system-protected and cannot be deleted ("Все", "Мужчина", "Женщина").
 */
export function isProtectedTag(tag: string): boolean {
  const lower = tag.trim().toLowerCase();
  return PROTECTED_TAGS.some((p) => p.toLowerCase() === lower);
}

/**
 * Resolves the exact artwork & placement geometry of a WardrobeItem for the active mannequin gender.
 * If the item defines a matching gender variant, that variant is immediately chosen without duplicating items in Wardrobe.
 */
export function resolveItemForGender(
  item: WardrobeItem,
  gender: MannequinGender = 'male'
): GarmentGenderVariant {
  const exact = item.genderVariants?.[gender];
  if (exact) return exact;
  return {
    width: item.width,
    height: item.height,
    defaultX: item.defaultX,
    defaultY: item.defaultY,
    lineSrc: item.lineSrc,
    fillSrc: item.fillSrc,
  };
}

/**
 * Returns which genders a WardrobeItem supports based on its variants and gender tags.
 */
export function getItemSupportedGenders(item: WardrobeItem): {
  male: boolean;
  female: boolean;
} {
  const hasMaleVariant = Boolean(item.genderVariants?.male);
  const hasFemaleVariant = Boolean(item.genderVariants?.female);
  if (hasMaleVariant || hasFemaleVariant) {
    return {
      male: hasMaleVariant || item.tags.includes('Мужчина'),
      female: hasFemaleVariant || item.tags.includes('Женщина'),
    };
  }
  const hasMaleTag = item.tags.includes('Мужчина');
  const hasFemaleTag = item.tags.includes('Женщина');
  if (hasMaleTag || hasFemaleTag) {
    return { male: hasMaleTag, female: hasFemaleTag };
  }
  return { male: true, female: true };
}

/**
 * Extracts unique non-base garment colors currently active in the outfit,
 * plus curated accent neutrals for quick swatch matching.
 */
export function extractOutfitPalette(layers: StudioLayer[]): string[] {
  const seen = new Set<string>();
  const colors: string[] = [];

  for (const layer of layers) {
    if (layer.isBase || !layer.visible) continue;
    const hex = normalizeHex(layer.color);
    if (!seen.has(hex)) {
      seen.add(hex);
      colors.push(hex);
    }
  }

  const studioAccents = ['#5B7C99', '#2E3A4D', '#C98A4B', '#666E4C', '#24262C', '#F4F5F7', '#D63E4B'];
  for (const accent of studioAccents) {
    if (colors.length >= 7) break;
    if (!seen.has(accent)) {
      seen.add(accent);
      colors.push(accent);
    }
  }

  return colors.slice(0, 7);
}

/**
 * Creates a fresh StudioLayer from a WardrobeItem, automatically selecting the variant matching `gender`.
 */
export function createLayerFromItem(
  item: WardrobeItem,
  uniqueSuffix?: string,
  gender: MannequinGender = 'male'
): StudioLayer {
  const suffix = uniqueSuffix ?? `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const resolved = resolveItemForGender(item, gender);
  return {
    id: `layer_${item.id}_${suffix}`,
    itemId: item.id,
    name: item.name,
    slot: item.slot,
    x: resolved.defaultX,
    y: resolved.defaultY,
    width: resolved.width,
    height: resolved.height,
    scale: 100,
    rotation: 0,
    opacity: 100,
    flipX: false,
    flipY: false,
    color: normalizeHex(item.defaultColor),
    visible: true,
    locked: false,
    appliedGender: gender,
    lineSrc: resolved.lineSrc,
    fillSrc: resolved.fillSrc,
  };
}

/**
 * Inserts or replaces a layer in the stack (index 0 = topmost visual layer,
 * last index = locked Base Mannequin), automatically resolving the gender-specific cut.
 */
export function equipItemOnLayers(
  layers: StudioLayer[],
  item: WardrobeItem,
  mode: EquipMode,
  uniqueSuffix?: string,
  gender: MannequinGender = 'male'
): { layers: StudioLayer[]; selectedLayerId: string } {
  const newLayer = createLayerFromItem(item, uniqueSuffix, gender);

  if (mode === 'replace') {
    const existingIndex = layers.findIndex((l) => !l.isBase && l.slot === item.slot);
    if (existingIndex !== -1) {
      const next = [...layers];
      next[existingIndex] = newLayer;
      return { layers: next, selectedLayerId: newLayer.id };
    }
  }

  // Insert in natural visual Z-priority (back straps/head on top, torso middle, legs/feet lower, base always last)
  const slotPriority: Record<BodySlot, number> = {
    back: 0,
    head: 1,
    neck: 2,
    arms: 3,
    torso: 4,
    hands: 5,
    legs: 6,
    feet: 7,
  };

  const targetPrio = slotPriority[item.slot];
  let insertIndex = layers.findIndex((l) => l.isBase);
  if (insertIndex === -1) insertIndex = layers.length;

  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i];
    if (layer.isBase) {
      insertIndex = i;
      break;
    }
    const existingPrio = slotPriority[layer.slot as BodySlot] ?? 4;
    if (targetPrio <= existingPrio) {
      insertIndex = i;
      break;
    }
  }

  const next = [...layers];
  next.splice(insertIndex, 0, newLayer);
  return { layers: next, selectedLayerId: newLayer.id };
}

/**
 * Switches the base mannequin layer to the target gender AND automatically swaps
 * every equipped garment layer that provides a variant for that gender (preserving color, opacity, flips, etc.).
 */
export function switchLayersMannequinGender(
  layers: StudioLayer[],
  wardrobe: WardrobeItem[],
  targetGender: MannequinGender,
  newBaseLayer: StudioLayer
): StudioLayer[] {
  const byId = new Map(wardrobe.map((w) => [w.id, w]));

  return layers.map((layer) => {
    if (layer.isBase) {
      return {
        ...newBaseLayer,
        visible: layer.visible,
        opacity: layer.opacity,
      };
    }

    const item = byId.get(layer.itemId);
    if (!item) return layer;

    const variant = item.genderVariants?.[targetGender];
    if (!variant) return layer;

    return {
      ...layer,
      x: variant.defaultX,
      y: variant.defaultY,
      width: variant.width,
      height: variant.height,
      lineSrc: variant.lineSrc,
      fillSrc: variant.fillSrc,
      appliedGender: targetGender,
    };
  });
}

/**
 * Moves a non-base layer up (towards index 0) or down (towards base, never below base).
 */
export function moveLayerOrder(
  layers: StudioLayer[],
  layerId: string,
  direction: 'up' | 'down'
): StudioLayer[] {
  const idx = layers.findIndex((l) => l.id === layerId);
  if (idx === -1 || layers[idx].isBase) return layers;

  const baseIdx = layers.findIndex((l) => l.isBase);
  const maxMovableIdx = baseIdx === -1 ? layers.length - 1 : baseIdx - 1;
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;

  if (targetIdx < 0 || targetIdx > maxMovableIdx) return layers;

  const next = [...layers];
  const [moved] = next.splice(idx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

/**
 * Reorders a layer via drag-and-drop while keeping Base Mannequin pinned at the bottom.
 */
export function reorderLayerByIds(
  layers: StudioLayer[],
  sourceId: string,
  targetId: string
): StudioLayer[] {
  if (sourceId === targetId) return layers;
  const sourceIdx = layers.findIndex((l) => l.id === sourceId);
  const targetIdx = layers.findIndex((l) => l.id === targetId);
  if (sourceIdx === -1 || targetIdx === -1) return layers;
  if (layers[sourceIdx].isBase || layers[targetIdx].isBase) return layers;

  const next = [...layers];
  const [moved] = next.splice(sourceIdx, 1);
  next.splice(targetIdx, 0, moved);
  return next;
}

/**
 * Duplicates a non-base layer with a subtle offset right above the original.
 */
export function duplicateLayerInStack(
  layers: StudioLayer[],
  layerId: string,
  uniqueSuffix?: string
): { layers: StudioLayer[]; selectedLayerId: string | null } {
  const idx = layers.findIndex((l) => l.id === layerId);
  if (idx === -1 || layers[idx].isBase) {
    return { layers, selectedLayerId: layerId };
  }
  const orig = layers[idx];
  const suffix = uniqueSuffix ?? `${Date.now().toString(36)}_copy`;
  const copy: StudioLayer = {
    ...orig,
    id: `${orig.id}_${suffix}`,
    name: `${orig.name} (копия)`,
    x: Math.round(orig.x + 18),
    y: Math.round(orig.y + 18),
    locked: false,
  };
  const next = [...layers];
  next.splice(idx, 0, copy);
  return { layers: next, selectedLayerId: copy.id };
}

/**
 * Removes a non-base layer and returns next reasonable selection.
 */
export function deleteLayerFromStack(
  layers: StudioLayer[],
  layerId: string
): { layers: StudioLayer[]; selectedLayerId: string | null } {
  const idx = layers.findIndex((l) => l.id === layerId);
  if (idx === -1 || layers[idx].isBase) {
    return { layers, selectedLayerId: layerId };
  }
  const next = layers.filter((l) => l.id !== layerId);
  const nextCandidate = next[Math.min(idx, next.length - 1)];
  const selectable = nextCandidate && !nextCandidate.isBase
    ? nextCandidate.id
    : next.find((l) => !l.isBase)?.id ?? null;

  return { layers: next, selectedLayerId: selectable };
}

/**
 * History helpers (Undo / Redo).
 */
export function pushHistory(history: HistoryState, nextPresent: StudioLayer[]): HistoryState {
  const past = [...history.past, history.present].slice(-MAX_HISTORY);
  return {
    past,
    present: nextPresent,
    future: [],
  };
}

export function undoHistory(history: HistoryState): HistoryState {
  if (history.past.length === 0) return history;
  const previous = history.past[history.past.length - 1];
  return {
    past: history.past.slice(0, -1),
    present: previous,
    future: [history.present, ...history.future].slice(0, MAX_HISTORY),
  };
}

export function redoHistory(history: HistoryState): HistoryState {
  if (history.future.length === 0) return history;
  const next = history.future[0];
  return {
    past: [...history.past, history.present].slice(-MAX_HISTORY),
    present: next,
    future: history.future.slice(1),
  };
}

/**
 * Builds a random, coherent outfit using items compatible with the active mannequin gender.
 */
export function buildRandomOutfit(
  wardrobe: WardrobeItem[],
  baseLayer: StudioLayer,
  rng: () => number = Math.random,
  gender: MannequinGender = 'male'
): { layers: StudioLayer[]; selectedLayerId: string | null } {
  const pick = <T,>(arr: T[]): T | null =>
    arr.length > 0 ? arr[Math.floor(rng() * arr.length)] : null;

  const genderTag = GENDER_TAG_MAP[gender];
  const compatible = wardrobe.filter((w) => {
    if (w.genderVariants?.[gender]) return true;
    const hasMale = w.tags.includes('Мужчина');
    const hasFemale = w.tags.includes('Женщина');
    if (hasMale || hasFemale) return w.tags.includes(genderTag);
    return true;
  });

  const pool = compatible.length > 0 ? compatible : wardrobe;
  const bySlot = (slot: BodySlot) => pool.filter((w) => w.slot === slot);

  const curatedColors = [
    '#5B7C99',
    '#3B4659',
    '#C98A4B',
    '#666E4C',
    '#7D4B4B',
    '#323640',
    '#4A5E5A',
    '#7B6D8D',
    '#8A775A',
    '#2C323B',
  ];

  const chosen: WardrobeItem[] = [];

  const backItem = rng() > 0.35 ? pick(bySlot('back')) : null;
  if (backItem) chosen.push(backItem);

  const headItem = rng() > 0.25 ? pick(bySlot('head')) : null;
  if (headItem) chosen.push(headItem);

  const neckItem = rng() > 0.5 ? pick(bySlot('neck')) : null;
  if (neckItem) chosen.push(neckItem);

  const armsItem = rng() > 0.55 ? pick(bySlot('arms')) : null;
  if (armsItem) chosen.push(armsItem);

  const torsoItems = bySlot('torso');
  const outerTorso = pick(torsoItems);
  if (outerTorso) chosen.push(outerTorso);
  const hoodie = torsoItems.find((w) => w.id !== outerTorso?.id && w.id.includes('hoodie'));
  if (hoodie && rng() > 0.35) {
    chosen.push(hoodie);
  }

  const handsItem = rng() > 0.6 ? pick(bySlot('hands')) : null;
  if (handsItem) chosen.push(handsItem);

  const legsItem = pick(bySlot('legs'));
  if (legsItem) chosen.push(legsItem);

  const feetItem = pick(bySlot('feet'));
  if (feetItem) chosen.push(feetItem);

  const newLayers: StudioLayer[] = chosen.map((item, idx) => {
    const layer = createLayerFromItem(item, `rnd_${idx}_${Math.floor(rng() * 10000)}`, gender);
    if (rng() > 0.4) {
      layer.color = curatedColors[Math.floor(rng() * curatedColors.length)];
    }
    return layer;
  });

  newLayers.push({ ...baseLayer });
  const selected = newLayers.find((l) => l.slot === 'torso') ?? newLayers[0] ?? null;
  return {
    layers: newLayers,
    selectedLayerId: selected && !selected.isBase ? selected.id : null,
  };
}

/**
 * Converts a base64 data URL into Uint8Array for JSZip packaging.
 */
export function dataUrlToBytes(dataUrl: string): { mime: string; bytes: Uint8Array } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    const utf8Match = dataUrl.match(/^data:([^;,]+)(?:;charset=[^,]+)?,(.+)$/);
    if (utf8Match) {
      const decoded = decodeURIComponent(utf8Match[2]);
      const encoder = new TextEncoder();
      return { mime: utf8Match[1], bytes: encoder.encode(decoded) };
    }
    throw new Error('Unsupported data URL format');
  }

  const mime = match[1];
  const base64 = match[2];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { mime, bytes };
}

/**
 * Converts raw bytes + mime type into a base64 data URL.
 */
export function bytesToDataUrl(bytes: Uint8Array, mime: string): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return `data:${mime};base64,${btoa(binary)}`;
}

function guessMimeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  return 'image/png';
}

function extFromMime(mime: string): string {
  if (mime.includes('svg')) return 'svg';
  if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
  if (mime.includes('webp')) return 'webp';
  return 'png';
}

/**
 * Packages custom WardrobeItems (including optional male/female genderVariants) + references
 * into a real .CltMLib ZIP archive with manifest.json, assets/, and refs/.
 */
export async function buildCltmLibArchive(params: {
  packId: string;
  name: string;
  author: string;
  description?: string;
  items: WardrobeItem[];
}): Promise<Uint8Array> {
  const zip = new JSZip();
  const assetsFolder = zip.folder('assets');
  const refsFolder = zip.folder('refs');

  const manifestAssets: CltmLibManifest['assets'] = [];

  for (const item of params.items) {
    const lineData = item.lineSrc ? dataUrlToBytes(item.lineSrc) : null;
    const fillData = dataUrlToBytes(item.fillSrc);
    const fillExt = extFromMime(fillData.mime);
    const fillFile = `assets/${item.id}_fill.${fillExt}`;
    assetsFolder?.file(`${item.id}_fill.${fillExt}`, fillData.bytes);

    let lineFile = '';
    if (lineData) {
      const lineExt = extFromMime(lineData.mime);
      lineFile = `assets/${item.id}_line.${lineExt}`;
      assetsFolder?.file(`${item.id}_line.${lineExt}`, lineData.bytes);
    }

    let manifestGenderVariants: Partial<Record<MannequinGender, CltmLibManifestVariant>> | undefined;
    if (item.genderVariants) {
      manifestGenderVariants = {};
      for (const g of ['male', 'female'] as MannequinGender[]) {
        const variant = item.genderVariants[g];
        if (!variant) continue;
        const vFillData = dataUrlToBytes(variant.fillSrc);
        const vFillExt = extFromMime(vFillData.mime);
        const vFillName = `${item.id}_${g}_fill.${vFillExt}`;
        assetsFolder?.file(vFillName, vFillData.bytes);

        let vLineFile = '';
        if (variant.lineSrc) {
          const vLineData = dataUrlToBytes(variant.lineSrc);
          const vLineExt = extFromMime(vLineData.mime);
          const vLineName = `${item.id}_${g}_line.${vLineExt}`;
          assetsFolder?.file(vLineName, vLineData.bytes);
          vLineFile = `assets/${vLineName}`;
        }

        manifestGenderVariants[g] = {
          offset_x: Math.round(variant.defaultX),
          offset_y: Math.round(variant.defaultY),
          width: Math.round(variant.width),
          height: Math.round(variant.height),
          fillFile: `assets/${vFillName}`,
          lineFile: vLineFile,
        };
      }
    }

    const manifestRefs: NonNullable<CltmLibManifest['assets'][number]['references']> = [];

    for (const ref of item.references) {
      if (ref.imageSrc.startsWith('data:')) {
        const refData = dataUrlToBytes(ref.imageSrc);
        const refExt = extFromMime(refData.mime);
        const refFileName = `${ref.id}.${refExt}`;
        refsFolder?.file(refFileName, refData.bytes);
        manifestRefs.push({
          id: ref.id,
          title: ref.title,
          caption: ref.caption,
          material: ref.material,
          file: `refs/${refFileName}`,
        });
      }
    }

    manifestAssets.push({
      id: item.id,
      name: item.name,
      slot: item.slot,
      tags: item.tags,
      defaultColor: normalizeHex(item.defaultColor),
      offset_x: Math.round(item.defaultX),
      offset_y: Math.round(item.defaultY),
      width: Math.round(item.width),
      height: Math.round(item.height),
      lineFile,
      fillFile,
      genderVariants: manifestGenderVariants,
      references: manifestRefs,
    });
  }

  const manifest: CltmLibManifest = {
    format: 'CltMLib',
    version: '1.0.4',
    packId: params.packId,
    name: params.name,
    author: params.author,
    description: params.description,
    canvasWidth: CANVAS_WIDTH,
    canvasHeight: CANVAS_HEIGHT,
    assets: manifestAssets,
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

/**
 * Parses a .CltMLib ZIP archive (ArrayBuffer / Uint8Array / Blob) into a CltmPack and WardrobeItem[].
 */
export async function parseCltmLibArchive(
  input: ArrayBuffer | Uint8Array | Blob
): Promise<{ pack: CltmPack; items: WardrobeItem[] }> {
  const zip = await JSZip.loadAsync(input);
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) {
    throw new Error('Архив .CltMLib не содержит manifest.json');
  }

  const manifestText = await manifestFile.async('string');
  const manifest = JSON.parse(manifestText) as CltmLibManifest;

  if (manifest.format !== 'CltMLib' || !Array.isArray(manifest.assets)) {
    throw new Error('Некорректный формат manifest.json в .CltMLib');
  }

  const items: WardrobeItem[] = [];

  for (const asset of manifest.assets) {
    const fillZip = zip.file(asset.fillFile);
    const lineZip = asset.lineFile ? zip.file(asset.lineFile) : null;
    if (!fillZip) {
      throw new Error(`Отсутствует файл заливки ассета ${asset.name} (${asset.fillFile})`);
    }

    const fillBytes = await fillZip.async('uint8array');
    const fillSrc = bytesToDataUrl(fillBytes, guessMimeFromFilename(asset.fillFile));
    let lineSrc = '';
    if (lineZip) {
      const lineBytes = await lineZip.async('uint8array');
      lineSrc = bytesToDataUrl(lineBytes, guessMimeFromFilename(asset.lineFile));
    }

    let genderVariants: Partial<Record<MannequinGender, GarmentGenderVariant>> | undefined;
    if (asset.genderVariants) {
      genderVariants = {};
      for (const g of ['male', 'female'] as MannequinGender[]) {
        const mv = asset.genderVariants[g];
        if (!mv) continue;
        const vFillZip = zip.file(mv.fillFile);
        if (!vFillZip) continue;
        const vFillBytes = await vFillZip.async('uint8array');
        const vFillSrc = bytesToDataUrl(vFillBytes, guessMimeFromFilename(mv.fillFile));
        let vLineSrc = '';
        if (mv.lineFile) {
          const vLineZip = zip.file(mv.lineFile);
          if (vLineZip) {
            const vLineBytes = await vLineZip.async('uint8array');
            vLineSrc = bytesToDataUrl(vLineBytes, guessMimeFromFilename(mv.lineFile));
          }
        }
        genderVariants[g] = {
          width: mv.width || asset.width || 600,
          height: mv.height || asset.height || 600,
          defaultX: mv.offset_x ?? asset.offset_x ?? 700,
          defaultY: mv.offset_y ?? asset.offset_y ?? 700,
          fillSrc: vFillSrc,
          lineSrc: vLineSrc,
        };
      }
    }

    const references: ReferenceItem[] = [];
    if (Array.isArray(asset.references)) {
      for (const ref of asset.references) {
        const refZip = zip.file(ref.file);
        if (refZip) {
          const refBytes = await refZip.async('uint8array');
          references.push({
            id: ref.id,
            title: ref.title,
            caption: ref.caption,
            material: ref.material,
            imageSrc: bytesToDataUrl(refBytes, guessMimeFromFilename(ref.file)),
            itemId: asset.id,
          });
        }
      }
    }

    items.push({
      id: asset.id,
      name: asset.name,
      slot: asset.slot,
      tags: asset.tags?.length ? asset.tags : ['Стритвир'],
      packId: manifest.packId,
      width: asset.width || 600,
      height: asset.height || 600,
      defaultX: asset.offset_x ?? 700,
      defaultY: asset.offset_y ?? 700,
      defaultColor: normalizeHex(asset.defaultColor || '#5B7C99'),
      lineSrc,
      fillSrc,
      genderVariants,
      references,
    });
  }

  const pack: CltmPack = {
    id: manifest.packId,
    name: manifest.name || 'Импортированный пак',
    author: manifest.author || 'Художник',
    version: manifest.version || '1.0.0',
    description: manifest.description,
    itemCount: items.length,
    isBuiltIn: false,
  };

  return { pack, items };
}

/**
 * Serializes & validates a .CltMProj project JSON file.
 */
export function serializeProject(project: CltmProjectFile): string {
  return JSON.stringify(project, null, 2);
}

export function parseProject(jsonText: string): CltmProjectFile {
  const parsed = JSON.parse(jsonText) as CltmProjectFile;
  if (parsed.format !== 'CltMProj' || !Array.isArray(parsed.layers)) {
    throw new Error('Файл не является корректным проектом .CltMProj');
  }
  return parsed;
}

/**
 * Adds a normalized custom tag (case-insensitive deduplication, excludes protected tags).
 */
export function addCustomTag(existingTags: string[], rawTag: string): {
  tags: string[];
  added: string | null;
} {
  const cleaned = rawTag.trim().replace(/\s+/g, ' ').slice(0, 24);
  if (!cleaned || isProtectedTag(cleaned)) {
    return { tags: existingTags, added: null };
  }
  const exists = existingTags.some((t) => t.toLowerCase() === cleaned.toLowerCase());
  if (exists) {
    return { tags: existingTags, added: null };
  }
  return { tags: [...existingTags, cleaned], added: cleaned };
}

/**
 * Removes any non-protected tag (all tags EXCEPT "Все", "Мужчина", "Женщина")
 * from the available tag list and strips it from all wardrobe items.
 */
export function removeTagFromStudio(
  availableTags: string[],
  wardrobe: WardrobeItem[],
  tagToRemove: string
): { availableTags: string[]; wardrobe: WardrobeItem[]; removed: boolean } {
  if (isProtectedTag(tagToRemove)) {
    return { availableTags, wardrobe, removed: false };
  }
  const exists = availableTags.includes(tagToRemove);
  if (!exists) {
    return { availableTags, wardrobe, removed: false };
  }
  const nextTags = availableTags.filter((t) => t !== tagToRemove);
  const nextWardrobe = wardrobe.map((item) => ({
    ...item,
    tags: item.tags.filter((t) => t !== tagToRemove),
  }));
  return { availableTags: nextTags, wardrobe: nextWardrobe, removed: true };
}

/**
 * Backwards-compatible helper alias kept for tests.
 */
export function removeCustomTag(
  customTags: string[],
  wardrobe: WardrobeItem[],
  tagToRemove: string
): { customTags: string[]; wardrobe: WardrobeItem[] } {
  const res = removeTagFromStudio(customTags, wardrobe, tagToRemove);
  return { customTags: res.availableTags, wardrobe: res.wardrobe };
}

/**
 * Toggles a tag on a specific WardrobeItem.
 */
export function toggleWardrobeItemTag(
  wardrobe: WardrobeItem[],
  itemId: string,
  tag: string
): WardrobeItem[] {
  return wardrobe.map((item) => {
    if (item.id !== itemId) return item;
    const has = item.tags.includes(tag);
    return {
      ...item,
      tags: has ? item.tags.filter((t) => t !== tag) : [...item.tags, tag],
    };
  });
}

/**
 * Deletes an item from the wardrobe and recalculates pack item counts.
 */
export function removeWardrobeItem(
  wardrobe: WardrobeItem[],
  packs: CltmPack[],
  itemId: string
): { wardrobe: WardrobeItem[]; packs: CltmPack[]; removedItem: WardrobeItem | null } {
  const removedItem = wardrobe.find((w) => w.id === itemId) ?? null;
  if (!removedItem) return { wardrobe, packs, removedItem: null };
  const nextWardrobe = wardrobe.filter((w) => w.id !== itemId);
  const nextPacks = packs.map((pack) => ({
    ...pack,
    itemCount: nextWardrobe.filter((w) => w.packId === pack.id).length,
  }));
  return { wardrobe: nextWardrobe, packs: nextPacks, removedItem };
}
