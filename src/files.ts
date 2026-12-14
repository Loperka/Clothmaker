import { blobs, blob, defer, hash, references } from './images'
export type Desktop = {
  load: (key: string) => Promise<Uint8Array | null>
  put: (key: string, data: Uint8Array) => Promise<void>
  forget: (key: string) => Promise<void>
  save: (
    name: string,
    bytes: Uint8Array,
    reuse: boolean,
    copyOf?: string,
    protectNewTarget?: boolean,
  ) => Promise<boolean>
  photo: (bytes: Uint8Array) => Promise<void>
  dirty: (flag: boolean) => Promise<void>
  reset: () => Promise<void>
  ready: () => Promise<void>
  close: (discard?: boolean) => Promise<void>
  onOpen: (cb: (name: string, bytes: Uint8Array) => void) => () => void
  onClose: (cb: () => void) => () => void
}
export const desktop = (window as any).clothmakerAPI as Desktop | undefined
let db: Promise<IDBDatabase> | undefined
async function io(key: string, value?: Uint8Array | null) {
  if (desktop) {
    if (value === undefined) return desktop.load(key)
    if (value === null) await desktop.forget(key)
    else await desktop.put(key, value)
    return null
  }
  db ??= new Promise<IDBDatabase>((ok, bad) => {
    const op = indexedDB.open('ClothmakerStudio', 1)
    op.onupgradeneeded = () => op.result.createObjectStore('objects')
    op.onsuccess = () => ok(op.result)
    op.onerror = () => bad(op.error)
  })
  const f = await db
  return new Promise<Uint8Array | null>((ok, bad) => {
    const t = f.transaction('objects', value === undefined ? 'readonly' : 'readwrite'),
      o = t.objectStore('objects')
    const r = value === undefined ? o.get(key) : value === null ? o.delete(key) : o.put(value, key)
    t.oncomplete = () => ok(value === undefined ? r.result : null)
    t.onabort = t.onerror = () => bad(t.error)
  })
}
const persisted = new Set<string>()
export async function persist(key: string, value: unknown, assets = false) {
  if (assets)
    for (const r of references(value)) {
      if (persisted.has(r.hash)) continue
      await io('object-' + r.hash, new Uint8Array(await (await blob(r)).arrayBuffer()))
      persisted.add(r.hash)
    }
  await io('meta-' + key, new TextEncoder().encode(JSON.stringify(value)))
}
export const forget = (key: string) => io('meta-' + key, null)
export async function load<T>(key: string, assets: boolean | 'catalog' = false): Promise<T | undefined> {
  const raw = await io('meta-' + key)
  if (!raw) return
  const data = JSON.parse(new TextDecoder().decode(raw))
  if (assets)
    for (const r of references(data)) {
      if (blobs.has(r.hash)) continue
      const read = async () => {
        const b = await io('object-' + r.hash)
        if (!b || (await hash(new Uint8Array(b).buffer)) !== r.hash)
          throw Error('Не удалось восстановить ресурс ' + r.hash.slice(0, 8))
        // A catalog entry is only a promise. A complete imported project
        // must be able to repair a missing or damaged deferred photo.
        persisted.add(r.hash)
        return new Blob([new Uint8Array(b)], { type: r.mime })
      }
      if (assets === 'catalog') defer(r, read)
      else blobs.set(r.hash, await read())
    }
  return data
}
export function suggestedName(name: string, copyOf?: string) {
  name = name.replace(/[\\/:*?"<>|]/g, '-')
  if (copyOf && name.normalize().toLowerCase() === copyOf.normalize().toLowerCase())
    name = name.replace(/\.CltMProj$/i, ' — копия.CltMProj')
  return name
}
export async function save(
  name: string,
  bytes: ArrayBuffer,
  reuse = false,
  copyOf?: string,
  protectNewTarget = false,
) {
  name = suggestedName(name, copyOf)
  if (desktop)
    return desktop.save(name, new Uint8Array(bytes), reuse && !copyOf, copyOf, protectNewTarget)
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(new Blob([bytes]))
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
  return true
}
