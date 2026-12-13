import WorkerZip from './zip.worker?worker&inline'
import { references, pathFor, blob, blobs, hash, fingerprint } from './images'
import type { BaseFile, ProjectFile, LibraryFile, LegacyProject, ImageRef, NamedProject } from './models'
import { characterSchema, imageRef } from './character'
import { directions } from './geometry'
import { compatible } from './fit'
import { lookNameLimit, maxLooks, normalizedName } from './looks'
import { z } from 'zod'
export type Archive = ProjectFile | LibraryFile | BaseFile
export const ext = { base: 'CltMBase', library: 'CltMLib', project: 'CltMProj' }
const root = { base: 'base.json', project: 'project.json', library: 'manifest.json' }
const key = z.uuid(),
  n = z.number(),
  small = z.int().min(0).max(32768),
  size = z.int().positive().max(32768)
const pt = z.object({ x: n, y: n }),
  rect = z.object({ x: small, y: small, width: size, height: size }),
  hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  hashId = z.string().regex(/^[a-f0-9]{64}$/),
  img = z.object(imageRef.shape)
const name = z.string().trim().min(1).max(180),
  txt = z.string().max(2000)
const header = { formatVersion: z.literal('2.0') },
  common = { baseId: key, layoutHash: hashId }
const base = z.object({
  ...common,
  ...header,
  kind: z.literal('base'),
  name,
  version: name,
  canvas: z.object({ width: size, height: size }),
  views: z.record(
    z.enum(directions),
    z.object({
      rect,
      anchors: z.record(z.enum(['head', 'neck', 'shoulders', 'waist', 'hips', 'knees', 'feet']), pt),
    }),
  ),
  line: img,
  bodyMask: img,
  handMask: img.optional(),
  bodyColor: hex,
  preview: img.optional(),
})
const art = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('flat'), image: img }),
  z.object({ mode: z.literal('ink'), line: img, fills: z.array(z.object({ zoneId: key, mask: img })) }),
])
const item = z.object({
  id: key,
  name,
  slot: z.enum(['head', 'neck', 'torso', 'arms', 'hands', 'legs', 'feet', 'back']),
  tags: z.array(txt),
  thumb: img,
  zones: z.array(z.object({ id: key, name, defaultColor: hex })),
  photos: z
    .array(
      z.object({
        id: key,
        image: img,
        caption: txt,
        material: txt,
        source: txt.optional(),
        rights: txt.optional(),
      }),
    )
    .max(4),
  views: z.partialRecord(
    z.enum(directions),
    z.object({
      pivot: pt,
      parts: z
        .array(z.object({ id: key, name, rect, order: n, plane: z.enum(['behind', 'ahead']), art }))
        .min(1),
    }),
  ),
})
const info = z.object({
  ...common,
  name,
  packId: key,
  version: name,
  author: z.object({ name, url: txt.optional() }),
  license: txt.optional(),
})
const lib = info.extend({
  ...header,
  kind: z.literal('library'),
  preview: img,
  items: z.array(item).min(1),
})
const bool = z.boolean(),
  pct = n.min(0).max(200),
  deg = n.min(-180).max(180)
const trans = z.object({
  dx: n,
  dy: n,
  scaleX: n.positive(),
  scaleY: n.positive(),
  flipX: bool,
  flipY: bool,
  rotation: deg,
})
const legacy = z.strictObject({
  ...header,
  kind: z.literal('project'),
  projectId: key,
  name,
  savedAt: txt,
  base,
  preview: img,
  snapshots: z.array(z.object({ id: key, from: info, item })),
  instances: z.array(
    z.object({
      id: key,
      snapshotId: key,
      visible: bool,
      locked: bool,
      linked: bool,
      lockAspect: bool,
      opacity: n.min(0).max(1),
      transforms: z.partialRecord(z.enum(directions), trans),
      colors: z.record(key, hex),
      hsl: z.object({ hue: deg, saturation: pct, lightness: pct }),
    }),
  ),
  rows: z.array(
    z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('body'), visible: bool, locked: bool }),
      z.object({
        kind: z.literal('part'),
        view: z.enum(directions),
        visible: bool,
        instanceId: key,
        partId: key,
        mask: img.optional(),
      }),
    ]),
  ),
})
const project = legacy.extend({ formatVersion: z.literal('2.1'), character: characterSchema })
const lookInfo = z.strictObject({
  id: key,
  name: z.string().trim().min(1).max(lookNameLimit),
})
const outfit = lookInfo.extend({
  snapshots: legacy.shape.snapshots,
  instances: legacy.shape.instances,
  rows: legacy.shape.rows,
})
const named = project.extend({
  formatVersion: z.literal('2.2'),
  activeLook: lookInfo,
  otherLooks: z
    .array(outfit)
    .min(1)
    .max(maxLooks - 1),
})
const asset = z.discriminatedUnion('kind', [base, lib])
export function parseProject(data: unknown): LegacyProject | ProjectFile {
  const version = (data as { formatVersion?: string } | null)?.formatVersion
  check(
    version === '2.0' || version === '2.1' || version === '2.2',
    'Поддерживаются проекты версий 2.0, 2.1 и 2.2',
  )
  if (version === '2.0')
    check(!('character' in (data as object)), 'Карточку персонажа нельзя открыть как проект 2.0')
  const result = (version === '2.2' ? named : version === '2.1' ? project : legacy).safeParse(data)
  check(result.success, 'Некорректное описание проекта: ' + result.error?.issues[0]?.path.join('.'))
  return result.data
}
function worker<T>(payload: object, transfer: Transferable[] = []) {
  return new Promise<T>((resolve, reject) => {
    const w = new WorkerZip()
    w.onerror = (e) => {
      reject(Error(e.message || 'Ошибка обработки файла'))
      w.terminate()
    }
    w.onmessage = ({ data }) => {
      w.terminate()
      if (data.error) reject(Error(data.error))
      else resolve(data.bytes ?? data.files)
    }
    w.postMessage(payload, transfer)
  })
}
function check(v: unknown, msg = 'Несогласованные данные документа'): asserts v {
  if (!v) throw Error(msg)
}
export async function pack(a: Archive) {
  const files: Record<string, string | Blob> = { [root[a.kind]]: JSON.stringify(a) }
  for (const ref of references(a)) files[pathFor(ref)] = await blob(ref)
  const bytes = await worker<ArrayBuffer>({ pack: files })
  // Проверяем именно собранный ZIP до обращения к диалогу или записи на диск.
  // Распаковщик передаёт буфер воркеру, поэтому оригинал остаётся у вызывающей стороны.
  await unpack(bytes.slice(0), false)
  return bytes
}
export async function unpack(bytes: ArrayBuffer, cache = true): Promise<Archive | LegacyProject> {
  check(bytes.byteLength <= 512 << 20, 'Архив слишком большой')
  check(
    new Uint8Array(bytes)[0] === 80,
    'Нужен архив Clothmaker. Для старого JSON потребуются исходные изображения.',
  )
  const files = await worker<Record<string, Uint8Array<ArrayBuffer>>>({ unpack: bytes }, [bytes])
  const roots = Object.values(root).filter((p) => files[p])
  check(roots.length === 1, 'Не найдено описание документа')
  const obj = JSON.parse(new TextDecoder().decode(files[roots[0]]))
  let a: Archive | LegacyProject
  if (roots[0] === root.project) a = parseProject(obj)
  else {
    check(obj.formatVersion === '2.0', 'Поддерживаются базы и библиотеки версии 2.0')
    const parsed = asset.safeParse(obj)
    check(parsed.success, 'Некорректное описание данных: ' + parsed.error?.issues[0]?.path.join('.'))
    a = parsed.data
  }
  check(root[a.kind] === roots[0])
  const incoming = new Map<string, Blob>()
  for (const ref of references(a)) {
    const content = files[pathFor(ref)]
    check(
      content && (await hash(content.buffer)) === ref.hash,
      'Повреждён или отсутствует ресурс ' + ref.hash.slice(0, 8),
    )
    const d = new DataView(content.buffer)
    checkHeader(ref, d)
    incoming.set(ref.hash, new Blob([content], { type: ref.mime }))
  }
  await checkContents(a, files)
  if (cache) for (const [key, value] of incoming) if (!blobs.has(key)) blobs.set(key, value)
  return a
}

function checkHeader(ref: ImageRef, d: DataView) {
  if (ref.mime === 'image/png')
    check(
      d.getUint32(0) === 0x89504e47 && d.getUint32(16) * d.getUint32(20) <= 32000000,
      'Недопустимый PNG',
    )
  else check(d.getUint32(0) === 0x52494646 && d.getUint32(8) === 0x57454250, 'Недопустимый WebP')
}

// Local recovery already checks resource hashes in files.load(). Validate
// the same layout, scene graph and PNG dimensions as a portable archive,
// including inactive outfits, without re-packing all the bitmaps on boot.
export async function validateNamedRecovery(doc: NamedProject) {
  const headers: Record<string, Uint8Array<ArrayBuffer>> = {}
  for (const ref of references(doc)) {
    const raw = await (await blob(ref)).slice(0, 24).arrayBuffer()
    checkHeader(ref, new DataView(raw))
    headers[pathFor(ref)] = new Uint8Array(raw)
  }
  await checkContents(doc, headers)
}
async function checkContents(
  a: Archive | LegacyProject,
  files: Record<string, Uint8Array<ArrayBuffer>>,
) {
  function pngSize(r: { hash: string }, w: number, h: number) {
    const data = files['blobs/' + r.hash + '.png']
    check(data, 'Требуется PNG')
    const v = new DataView(data.buffer)
    check(v.getUint32(16) === w && v.getUint32(20) === h, 'Размер изображения не совпадает с описанием')
  }
  if (a.kind !== 'library') {
    const b = a.kind === 'base' ? a : a.base
    check((await fingerprint(b)) === b.layoutHash, 'Геометрия базы изменилась')
    for (const r of [b.line, b.bodyMask, b.handMask]) if (r) pngSize(r, b.canvas.width, b.canvas.height)
    let x = 0
    for (const v of directions) {
      const r = b.views[v].rect
      check(r.x === x && !r.y && r.height === b.canvas.height)
      x += r.width
    }
    check(x === b.canvas.width && x * b.canvas.height <= 32000000)
  }
  const scenes = a.kind !== 'project' ? [] : a.formatVersion === '2.2' ? [a, ...a.otherLooks] : [a]
  const items = a.kind === 'library' ? a.items : scenes.flatMap((s) => s.snapshots.map((p) => p.item))
  for (const it of items) {
    check(Object.keys(it.views).length)
    for (const view of Object.values(it.views))
      for (const p of view.parts) {
        check(p.rect.width * p.rect.height <= 32000000)
        if (p.art.mode === 'ink')
          for (const fill of p.art.fills) check(it.zones.some((x) => x.id === fill.zoneId))
        for (const r of references(p.art)) {
          const dv = new DataView(files[pathFor(r)].buffer)
          check(
            r.mime === 'image/png' &&
              dv.getUint32(16) === p.rect.width &&
              dv.getUint32(20) === p.rect.height,
            'Размер детали не совпадает с изображением',
          )
        }
      }
  }
  if (a.kind === 'library') check(new Set(a.items.map((i) => i.id)).size === a.items.length)
  if (a.kind !== 'project') return
  if (a.formatVersion === '2.2') {
    const labels = [a.activeLook, ...a.otherLooks]
    check(new Set(labels.map((l) => l.id)).size === labels.length)
    check(new Set(labels.map((l) => normalizedName(l.name))).size === labels.length)
    // Keep selections, pending gestures and local keys unambiguous across looks.
    const allInstances = scenes.flatMap((s) => s.instances.map((i) => i.id))
    const allSnapshots = scenes.flatMap((s) => s.snapshots.map((i) => i.id))
    check(new Set(allInstances).size === allInstances.length)
    check(new Set(allSnapshots).size === allSnapshots.length)
  }
  for (const scene of scenes) {
    const pending = new Set<string>()
    check(new Set(scene.instances.map((i) => i.id)).size === scene.instances.length)
    check(new Set(scene.snapshots.map((s) => s.id)).size === scene.snapshots.length)
    if (a.formatVersion === '2.2') check(scene.snapshots.every((s) => compatible(s.from, a.base)))
    const sizes = new Map<string, { width: number; height: number }>()

    for (const i of scene.instances) {
      const s = scene.snapshots.find((s) => s.id === i.snapshotId)
      check(s && compatible(s.from, a.base))
      for (const v of directions)
        if (s.item.views[v]) {
          check(i.transforms[v])
          for (const p of s.item.views[v]!.parts) {
            const k = i.id + v + p.id
            check(!pending.has(k))
            pending.add(k)
            sizes.set(k, p.rect)
          }
        }
    }
    check(scene.rows.filter((r) => r.kind === 'body').length === 1)
    for (const r of scene.rows)
      if (r.kind === 'part') {
        const k = r.instanceId + r.view + r.partId
        check(pending.delete(k))
        if (r.mask) {
          check(r.mask.mime === 'image/png')
          pngSize(r.mask, sizes.get(k)!.width, sizes.get(k)!.height)
        }
      }
    check(!pending.size)
  }
}
