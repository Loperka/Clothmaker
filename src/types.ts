export type BodySlot =
  | 'head'
  | 'neck'
  | 'torso'
  | 'arms'
  | 'hands'
  | 'legs'
  | 'feet'
  | 'back';

export type LayerSlot = BodySlot | 'base';

export type MannequinGender = 'male' | 'female';

export type ProtectedWardrobeTag = 'Все' | 'Мужчина' | 'Женщина';

export type DefaultWardrobeTag =
  | ProtectedWardrobeTag
  | 'Стритвир'
  | 'Фэнтези'
  | 'Броня'
  | 'Оверсайз'
  | 'Аксессуары';

export type WardrobeTag = string;

export type EquipMode = 'replace' | 'stack';

export type CanvasBgMode = 'checkered' | 'gray' | 'dark' | 'white';

export type InspectorTab = 'layers' | 'references';

export interface ReferenceItem {
  id: string;
  title: string;
  caption: string;
  material: string;
  imageSrc: string;
  itemId: string;
}

export interface GarmentGenderVariant {
  width: number;
  height: number;
  defaultX: number;
  defaultY: number;
  lineSrc: string;
  fillSrc: string;
}

export interface WardrobeItem {
  id: string;
  name: string;
  slot: BodySlot;
  tags: string[];
  packId: string;
  /** Default logical bounding box on 2000x3000 canvas */
  width: number;
  height: number;
  defaultX: number;
  defaultY: number;
  defaultColor: string;
  /** Separate lineart & recolorable fill data URLs or paths */
  lineSrc: string;
  fillSrc: string;
  /** Optional gender-specific cuts for the same non-duplicated Wardrobe item */
  genderVariants?: Partial<Record<MannequinGender, GarmentGenderVariant>>;
  /** Preview thumbnail (optional; falls back to combined fill + line rendering) */
  previewSrc?: string;
  /** Real fabric/construction references for artists */
  references: ReferenceItem[];
}

export interface StudioLayer {
  id: string;
  itemId: string;
  name: string;
  slot: LayerSlot;
  x: number;
  y: number;
  width: number;
  height: number;
  scale: number; // percentage, e.g. 100
  rotation: number; // degrees, -180..180
  opacity: number; // percentage, 0..100
  flipX: boolean;
  flipY: boolean;
  color: string; // HEX
  visible: boolean;
  locked: boolean;
  isBase?: boolean;
  appliedGender?: MannequinGender;
  lineSrc: string;
  fillSrc: string;
}

export interface CltmPack {
  id: string;
  name: string;
  author: string;
  version: string;
  description?: string;
  itemCount: number;
  isBuiltIn?: boolean;
}

export interface CltmLibManifestVariant {
  offset_x: number;
  offset_y: number;
  width: number;
  height: number;
  lineFile: string;
  fillFile: string;
}

export interface CltmLibManifestAsset {
  id: string;
  name: string;
  slot: BodySlot;
  tags: string[];
  defaultColor: string;
  offset_x: number;
  offset_y: number;
  width: number;
  height: number;
  lineFile: string;
  fillFile: string;
  genderVariants?: Partial<Record<MannequinGender, CltmLibManifestVariant>>;
  references?: {
    id: string;
    title: string;
    caption: string;
    material: string;
    file: string;
  }[];
}

export interface CltmLibManifest {
  format: 'CltMLib';
  version: string;
  packId: string;
  name: string;
  author: string;
  description?: string;
  canvasWidth: number;
  canvasHeight: number;
  assets: CltmLibManifestAsset[];
}

export interface CltmProjectFile {
  format: 'CltMProj';
  version: string;
  projectName: string;
  mannequinName: string;
  mannequinGender?: MannequinGender;
  savedAt: string;
  layers: StudioLayer[];
  selectedLayerId: string | null;
  viewSettings: {
    silhouetteMode: boolean;
    flipView: boolean;
    showGrid: boolean;
    bgMode: CanvasBgMode;
  };
}

export interface HistoryState {
  past: StudioLayer[][];
  present: StudioLayer[];
  future: StudioLayer[][];
}

export interface OpaqueBounds {
  x: number;
  y: number;
  width: number;
  height: number;
  empty: boolean;
}

export const CANVAS_WIDTH = 2000;
export const CANVAS_HEIGHT = 3000;

export const BODY_SLOTS: { id: BodySlot; label: string; shortLabel: string }[] = [
  { id: 'head', label: 'Голова', shortLabel: 'Head' },
  { id: 'neck', label: 'Шея', shortLabel: 'Neck' },
  { id: 'torso', label: 'Тело', shortLabel: 'Torso' },
  { id: 'arms', label: 'Руки', shortLabel: 'Arms' },
  { id: 'hands', label: 'Кисти', shortLabel: 'Hands' },
  { id: 'legs', label: 'Ноги', shortLabel: 'Legs' },
  { id: 'feet', label: 'Ступни', shortLabel: 'Feet' },
  { id: 'back', label: 'За спиной', shortLabel: 'Back' },
];

export const PROTECTED_TAGS: readonly ProtectedWardrobeTag[] = [
  'Все',
  'Мужчина',
  'Женщина',
];

export const GENDER_TAG_MAP: Record<MannequinGender, 'Мужчина' | 'Женщина'> = {
  male: 'Мужчина',
  female: 'Женщина',
};

export const WARDROBE_TAGS: WardrobeTag[] = [
  'Все',
  'Мужчина',
  'Женщина',
  'Стритвир',
  'Фэнтези',
  'Броня',
  'Оверсайз',
  'Аксессуары',
];

export const SLOT_DISPLAY_MAP: Record<LayerSlot, string> = {
  head: 'Head',
  neck: 'Neck',
  torso: 'Torso',
  arms: 'Arms',
  hands: 'Hands',
  legs: 'Legs',
  feet: 'Feet',
  back: 'Back',
  base: 'Base',
};

export const SLOT_RU_MAP: Record<LayerSlot, string> = {
  head: 'Голова',
  neck: 'Шея',
  torso: 'Тело',
  arms: 'Руки',
  hands: 'Кисти',
  legs: 'Ноги',
  feet: 'Ступни',
  back: 'За спиной',
  base: 'Манекен',
};
