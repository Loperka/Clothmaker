export type Id = string
export type Hash = string
export type Hex = string
export type View = 'right' | 'left' | 'front' | 'back'
export type Joint = 'head' | 'neck' | 'shoulders' | 'waist' | 'hips' | 'knees' | 'feet'
export type Point = { x: number; y: number }
export type Size = { width: number; height: number }
export type Rect = Point & Size
export type ImageRef = { hash: Hash; mime: 'image/png' | 'image/webp' }
export type Header<K extends string> = { kind: K; formatVersion: '2.0' }
export type BaseKey = { baseId: Id; layoutHash: Hash }
export type ViewSpec = { rect: Rect; anchors: Record<Joint, Point> }
export type BaseFile = Header<'base'> &
  BaseKey & {
    name: string
    version: string
    canvas: Size
    views: Record<View, ViewSpec>
    line: ImageRef
    bodyMask: ImageRef
    handMask?: ImageRef
    bodyColor: Hex
    preview?: ImageRef
  }
export type Slot = 'head' | 'neck' | 'torso' | 'arms' | 'hands' | 'legs' | 'feet' | 'back'
export type Zone = { id: Id; name: string; defaultColor: Hex }
export type Photo = {
  id: Id
  image: ImageRef
  caption: string
  material: string
  source?: string
  rights?: string
}
export type Art =
  | { mode: 'flat'; image: ImageRef }
  | { mode: 'ink'; line: ImageRef; fills: { zoneId: Id; mask: ImageRef }[] }
export type Part = {
  id: Id
  name: string
  rect: Rect
  art: Art
  plane: 'behind' | 'ahead'
  order: number
}
export type ItemView = { pivot: Point; parts: Part[] }
export type Item = {
  id: Id
  name: string
  slot: Slot
  tags: string[]
  thumb: ImageRef
  zones: Zone[]
  photos: Photo[]
  views: Partial<Record<View, ItemView>>
}
export type Author = { name: string; url?: string }
export type PackInfo = BaseKey & {
  packId: Id
  version: string
  name: string
  author: Author
  license?: string
}
export type LibraryFile = Header<'library'> &
  PackInfo & {
    preview: ImageRef
    items: Item[]
  }
export type Transform = {
  dx: number
  dy: number
  scaleX: number
  scaleY: number
  rotation: number
  flipX: boolean
  flipY: boolean
}
export type Hsl = { hue: number; saturation: number; lightness: number }
export type Snapshot = { id: Id; from: PackInfo; item: Item }
export type Instance = {
  id: Id
  snapshotId: Id
  visible: boolean
  locked: boolean
  opacity: number
  linked: boolean
  lockAspect: boolean
  transforms: Partial<Record<View, Transform>>
  colors: Record<Id, Hex>
  hsl: Hsl
}
export type Row =
  | { kind: 'body'; visible: boolean; locked: boolean }
  | { kind: 'part'; instanceId: Id; view: View; partId: Id; visible: boolean; mask?: ImageRef }
export type LegacyProject = Header<'project'> & {
  projectId: Id
  name: string
  savedAt: string
  base: BaseFile
  snapshots: Snapshot[]
  instances: Instance[]
  rows: Row[]
  preview: ImageRef
}
export type SingleProject = Omit<LegacyProject, 'formatVersion'> & {
  formatVersion: '2.1'
  character: import('./character').Character
}
export type OutfitScene = Pick<LegacyProject, 'snapshots' | 'instances' | 'rows'>
export type LookInfo = { id: Id; name: string }
export type NamedProject = Omit<SingleProject, 'formatVersion'> & {
  formatVersion: '2.2'
  activeLook: LookInfo
  otherLooks: (LookInfo & OutfitScene)[]
}
export type ProjectFile = SingleProject | NamedProject
