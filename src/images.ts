import type { ImageRef, BaseFile, Rect } from './models'
import { canonical, bounds } from './geometry'
export const id = () => crypto.randomUUID() as string
export type Canvas = HTMLCanvasElement
export const create = (w = 1, h = 1) => {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
export const ctx = (c: Canvas) => c.getContext('2d', { willReadFrequently: true })!
export function copy(image: CanvasImageSource, r: Rect) {
  const c = create(r.width, r.height)
  ctx(c).drawImage(image, -r.x, -r.y)
  return c
}
export function content(c: Canvas, r = { x: 0, y: 0, width: c.width, height: c.height }) {
  return bounds(ctx(c).getImageData(r.x, r.y, r.width, r.height).data, r.width, r.height)
}
export const encode = (c: Canvas, mime = 'image/png') =>
  new Promise<Blob>((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(Error('Не удалось создать изображение'))), mime, 0.91),
  )
export async function hash(bytes: ArrayBuffer) {
  const array = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(array, (v) => v.toString(16).padStart(2, '0')).join('')
}
export const fingerprint = (b: Pick<BaseFile, 'canvas' | 'views' | 'bodyMask'>) =>
  hash(
    new TextEncoder().encode(
      canonical({ canvas: b.canvas, views: b.views, bodyMaskHash: b.bodyMask.hash }),
    ).buffer,
  )
export const blobs = new Map<string, Blob>()
export async function register(blob: Blob): Promise<ImageRef> {
  const key = await hash(await blob.arrayBuffer())
  blobs.set(key, blob)
  return { hash: key, mime: blob.type as ImageRef['mime'] }
}
export async function raster(c: Canvas, webp = false) {
  return register(await encode(c, webp ? 'image/webp' : 'image/png'))
}
const readers = new Map<string, () => Promise<Blob>>()
export function defer(ref: ImageRef, read: () => Promise<Blob>) {
  readers.set(ref.hash, read)
}
export async function blob(ref: ImageRef) {
  const data = blobs.get(ref.hash) ?? (await readers.get(ref.hash)?.())
  if (!data) throw Error('Ресурс не найден: ' + ref.hash.slice(0, 8))
  return data
}
const pending = new Map<string, Promise<ImageBitmap>>()
const cache = new Map<string, ImageBitmap>()
let bytes = 0
export async function image(ref: ImageRef) {
  const key = ref.hash,
    old = cache.get(key)
  if (old) {
    cache.delete(key)
    cache.set(key, old)
    return old
  }
  if (!pending.has(key)) {
    pending.set(
      key,
      blob(ref)
        .then((b) => createImageBitmap(b))
        .then((img) => {
          bytes += img.width * img.height * 4
          cache.set(key, img)
          while (bytes > 256 * 1024 * 1024 && cache.size > 1) {
            const [k, v] = cache.entries().next().value!
            cache.delete(k)
            bytes -= v.width * v.height * 4
          }
          return img
        })
        .finally(() => pending.delete(key)),
    )
  }
  return pending.get(key)!
}
export function fit(
  c: Canvas,
  img: CanvasImageSource & { width: number; height: number },
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const r = Math.min(width / img.width, height / img.height)
  const g = ctx(c)
  g.imageSmoothingQuality = 'high'
  g.drawImage(
    img,
    x + (width - img.width * r) / 2,
    y + (height - img.height * r) / 2,
    img.width * r,
    img.height * r,
  )
}
export async function readPicture(f: Blob, limit = 0) {
  const pic = await createImageBitmap(f)
  try {
    if (pic.width * pic.height > 32000000) throw Error('Допустимо до 32 млн пикселей')
    const ratio = limit ? Math.min(limit / pic.width, 1) : 1
    const c = create(
      Math.max(1, Math.round(pic.width * ratio)),
      Math.max(1, Math.round(pic.height * ratio)),
    )
    fit(c, pic, 0, 0, c.width, c.height)
    return c
  } finally {
    pic.close()
  }
}
export const pathFor = (ref: ImageRef) =>
  'blobs/' + ref.hash + (ref.mime === 'image/png' ? '.png' : '.webp')
export function references(obj: unknown) {
  const out = new Map<string, ImageRef>()
  function visit(v: any) {
    if (!v || typeof v !== 'object') return
    if (v.mime && v.hash) out.set(v.hash, v)
    else Object.values(v).forEach(visit)
  }
  visit(obj)
  return Array.from(out.values())
}
