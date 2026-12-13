import { create as zustand } from 'zustand'
import { produce } from 'immer'
import type { BaseFile, ProjectFile, LibraryFile, Item, Instance, View, Transform } from './models'
import { load, persist, desktop, save, forget } from './files'
import { unpack, pack, ext, parseProject, type Archive } from './archive'
import { id, raster, create, fit } from './images'
import { fresh, add, remove, compatible, asCopy } from './scene'
import { hasCharacter } from './character'
import { lookup, compose, type Mode } from './render'
import { directions, delta } from './geometry'
import basePath from './data/Forma.CltMBase?url&inline'
import libPath from './data/Kontur.CltMLib?url&inline'
export type Modal =
  | 'library'
  | 'creator'
  | 'export'
  | 'character'
  | 'sheet'
  | 'base'
  | 'close'
  | 'help'
  | 'recover'
  | 'rename'
  | ''
export type Tool = 'move' | 'erase' | 'restore'
type Preferences = { off: string[]; favorites: string[]; libraries: string[]; base?: string }
type Recovery = { doc: ProjectFile; copyOf?: string }
interface State {
  doc: ProjectFile
  saved?: ProjectFile
  copyOf?: string
  downloaded?: ProjectFile
  past: ProjectFile[]
  future: ProjectFile[]
  selected: string
  focus: View
  view: View | 'all'
  detail: string
  framed: boolean
  mode: Mode
  mirror: boolean
  grid: boolean
  bg: number
  tool: Tool
  brush: number
  modal: Modal
  collapsed: boolean
  busy: string
  message: string
  tab: 'layers' | 'refs'
  prefs: Preferences
  packs: LibraryFile[]
  base: BaseFile
  starter: LibraryFile
  zoom: number
  pan: { x: number; y: number }
  recovery: Recovery[]
  currentSession: string
}
export const useStudio = zustand<State>(() => ({
  doc: null!,
  selected: '',
  focus: 'front',
  view: 'all',
  past: [],
  future: [],
  detail: '',
  framed: false,
  mode: 'color',
  mirror: false,
  grid: false,
  bg: 3,
  tool: 'move',
  brush: 28,
  modal: '',
  collapsed: false,
  busy: '',
  message: '',
  tab: 'layers',
  prefs: { off: [], favorites: [], libraries: [] },
  packs: [],
  base: null!,
  starter: null!,
  zoom: 1,
  pan: { x: 0, y: 0 },
  recovery: [],
  currentSession: id(),
}))
export const get = useStudio.getState,
  set = useStudio.setState
export const keyFor = (p: LibraryFile) => p.packId + '-' + p.version.replace(/[^\w-]/g, '-')
let timer = 0,
  auto = 0,
  maxWait = 0,
  queue = Promise.resolve()
export function notify(message: string) {
  set({ message })
  clearTimeout(timer)
  timer = window.setTimeout(() => set({ message: '' }), 4500)
}
export async function job(label: string, fn: () => Promise<unknown>) {
  if (get().busy) return
  set({ busy: label })
  try {
    return await fn()
  } catch (e) {
    console.error(e)
    notify(e instanceof Error ? e.message : String(e))
  } finally {
    set({ busy: '' })
  }
}
const prefs = async (change: Partial<Preferences>) => {
  const p = { ...get().prefs, ...change }
  set({ prefs: p })
  await persist('preferences', p)
}
export function toggle(which: 'off' | 'favorites', k: string) {
  const a = get().prefs[which]
  void prefs({ [which]: a.includes(k) ? a.filter((t) => t !== k) : [...a, k] }).catch((e) =>
    notify(e.message),
  )
}
// Старый редактор не должен пытаться загрузить снимки нового формата.
const recoverList = async () =>
  (await load<string[]>('history21')) ?? (await load<string[]>('history')) ?? []
function stopTimer() {
  clearTimeout(auto)
  clearTimeout(maxWait)
  auto = maxWait = 0
}
export function archiveSession() {
  stopTimer()
  const { doc, saved, currentSession, copyOf } = get()
  if (!doc || doc === saved) return queue
  queue = queue
    .then(async () => {
      const r = 'cs-' + currentSession + '-' + Date.now()
      const snapshot = { doc: { ...doc, savedAt: new Date().toISOString() }, copyOf }
      await persist(r, snapshot, true)
      const prev = await recoverList()
      await persist('history21', [r, ...prev.slice(0, 2)])
      set({ recovery: [snapshot, ...get().recovery.slice(0, 2)] })
      await persist('resume21', true)
      for (const key of prev.slice(2)) if (key.startsWith('cs-')) await forget(key)
    })
    .catch((e) => notify('Ошибка автовосстановления: ' + e.message))
  return queue
}
function schedule() {
  const dirty = get().doc !== get().saved
  void desktop?.dirty(dirty)
  clearTimeout(auto)
  if (!dirty) {
    stopTimer()
    return
  }
  auto = window.setTimeout(archiveSession, 2000)
  if (!maxWait) maxWait = window.setTimeout(archiveSession, 30000)
}
export function choose(key: string, v?: View, detail = '', frame = true) {
  const s = get(),
    inst = s.doc.instances.find((i) => i.id === key)
  let focus = v ?? s.focus
  if (inst && !inst.transforms[focus]) focus = Object.keys(inst.transforms)[0] as View
  set({ selected: key, focus, detail, framed: !!key && frame, tool: 'move' })
}
export async function dismissRecovery() {
  await queue
  await persist('resume21', false)
}
export function replace(doc: ProjectFile, dirty = false, copyOf?: string) {
  stopTimer()
  void desktop?.reset()
  set({
    doc,
    saved: dirty ? undefined : doc,
    copyOf,
    downloaded: undefined,
    past: [],
    future: [],
    selected: '',
    focus: 'front',
    view: 'all',
    detail: '',
    framed: false,
    modal: '',
    mode: 'color',
    tool: 'move',
    zoom: 1,
    pan: { x: 0, y: 0 },
    currentSession: id(),
  })
  schedule()
}
export function edit(fn: (d: ProjectFile) => void, baseline?: ProjectFile, transient = false) {
  const s = get(),
    base = baseline ?? s.doc,
    doc = produce(base, (d) => {
      fn(d)
    })
  if (transient) {
    set({ doc })
    return
  }
  if (doc === base) {
    if (s.doc !== base) set({ doc })
    return
  }
  set({ doc, past: [...s.past.slice(-49), base], future: [] })
  if (!doc.instances.some((i) => i.id === get().selected)) choose('')
  schedule()
}
export function change(fn: (i: Instance) => void, base?: ProjectFile, preview = false) {
  edit(
    (d) => {
      const i = d.instances.find((i) => i.id === get().selected)
      if (i) fn(i)
    },
    base,
    preview,
  )
}
export function transformTo(v: View, t: Transform, base?: ProjectFile, preview = false) {
  change(
    (i) => {
      const from = i.transforms[v]
      if (!from || i.locked) return
      for (const x of directions)
        if (i.transforms[x] && (v === x || i.linked)) i.transforms[x] = delta(i.transforms[x]!, from, t)
    },
    base,
    preview,
  )
}
export function history(undo = true) {
  const { doc, past, future, selected } = get()
  const next = undo ? past.at(-1) : future[0]
  if (!next) return
  set({
    doc: next,
    past: undo ? past.slice(0, -1) : [...past, doc],
    future: undo ? [doc, ...future] : future.slice(1),
  })
  choose(next.instances.some((i) => i.id === selected) ? selected : '', undefined, '', false)
  schedule()
}
export function wear(lib: LibraryFile, it: Item) {
  let key = ''
  edit((d) => {
    key = add(d, lib, it)
  })
  choose(key, get().view === 'all' ? 'front' : (get().view as View))
  set({ tab: 'layers' })
}
export function takeOff(key = get().selected) {
  const i = get().doc.instances.find((i) => i.id === key)
  if (!i) return
  if (i.locked) {
    notify('Сначала разблокируйте слой')
    return
  }
  edit((d) => {
    remove(d, key)
  })
}
export function duplicate() {
  const key = get().selected
  let added = ''
  edit((d) => {
    const i = d.instances.find((i) => i.id === key)
    if (!i) return
    const s = d.snapshots.find((s) => s.id === i.snapshotId)!
    added = add(d, s.from, s.item, i)
  })
  if (added) choose(added)
}
export function activePacks(s: State) {
  return s.packs.filter((p) => !s.prefs.off.includes(keyFor(p)) && compatible(p, s.doc.base))
}
export function randomize() {
  const pool = activePacks(get()).flatMap((p) => p.items.map((it) => ({ p, it })))
  edit((d) => {
    for (const slot of ['torso', 'legs', 'feet']) {
      const list = pool.filter((x) => x.it.slot === slot),
        old = d.instances.filter((i) => lookup(d, i).slot === slot)
      if (!list.length || old.some((i) => i.locked)) continue
      for (const i of old) remove(d, i.id)
      const { p, it } = list[Math.floor(Math.random() * list.length)]
      add(d, p, it)
    }
  })
  choose('')
}
export function switchView(v: View | 'all') {
  set({
    view: v,
    focus: v === 'all' ? get().focus : v,
    zoom: 1,
    pan: { x: 0, y: 0 },
    detail: '',
    tool: 'move',
  })
}
export async function install(a: LibraryFile) {
  const key = keyFor(a)
  if (get().packs.some((p) => keyFor(p) === key))
    throw Error('Эта версия уже есть в гардеробе. Для изменений выберите новую версию.')
  await persist('pack-' + key, a, true)
  await prefs({ libraries: [...get().prefs.libraries, key] })
  set({ packs: [...get().packs, a] })
  notify(
    compatible(a, get().doc.base)
      ? 'В гардероб добавлено вещей: ' + a.items.length
      : 'Библиотека установлена. Нужна соответствующая база.',
  )
}
export async function uninstall(a: LibraryFile) {
  if (!confirm('Удалить «' + a.name + '» ' + a.version + ' из гардероба?')) return
  const k = keyFor(a)
  await prefs({ libraries: get().prefs.libraries.filter((p) => p !== k) })
  await forget('pack-' + k)
  set({ packs: get().packs.filter((p) => keyFor(p) !== k) })
}
export async function saveArchive(a: Archive, reuse = false, copyOf?: string, current?: () => boolean) {
  const bytes = await pack(a)
  // The document can change while the worker is packing, before the main process sees the save.
  if (current && !current()) return false
  return save(a.name + '.' + ext[a.kind], bytes, reuse, copyOf)
}
async function savedProject(doc: ProjectFile) {
  if (get().doc !== doc) return
  set({ saved: doc, downloaded: undefined, copyOf: undefined })
  schedule()
  await dismissRecovery()
}
export async function confirmDownload() {
  const { downloaded, doc } = get()
  if (!desktop && downloaded === doc) await savedProject(doc)
}
export async function saveProject(as = false) {
  const { doc, copyOf, currentSession } = get()
  const current = () => get().currentSession === currentSession && get().doc === doc
  const t = create(600, 340)
  fit(t, await compose(doc), 0, 0, 600, 340)
  const saved = await saveArchive(
    { ...doc, preview: await raster(t, true), savedAt: new Date().toISOString() },
    !as && !copyOf,
    copyOf,
    current,
  )
  if (!saved || !current()) return false
  if (!desktop) {
    set({ downloaded: doc })
    notify(
      get().saved === doc
        ? 'Загрузка запрошена. Проверьте файл в загрузках браузера.'
        : 'Проверьте загрузки браузера. Если файл появился, нажмите «Файл скачан».',
    )
    return get().saved === doc
  }
  await savedProject(doc)
  if (!current()) return false
  notify('Проект сохранён')
  return true
}
export function canReplace() {
  return get().doc === get().saved || confirm('Заменить текущий образ без сохранения изменений?')
}
export async function useBase(base: BaseFile) {
  const d = get().doc
  const changed = !compatible(d.base, base)
  if (
    changed &&
    !d.instances.length &&
    hasCharacter(d.character) &&
    !confirm('Сменить манекен? Карточка персонажа и портреты сохранятся.')
  )
    return
  if (changed && d.instances.length && d !== get().saved) {
    if (!confirm('Сохранить текущий образ перед сменой базы? При отмене образ останется открытым.'))
      return
    if (!(await saveProject())) return
  }
  if (changed && d.instances.length && !confirm('База отличается. Начать новый образ с пустыми слоями?'))
    return
  if (base.baseId !== get().base.baseId) {
    await persist('custom-base', base, true)
    await prefs({ base: 'custom-base' })
  } else await prefs({ base: undefined })
  if (!changed) {
    edit((d) => {
      d.base = base
    })
    set({ modal: '' })
  } else {
    const keep = hasCharacter(d.character)
    const next = fresh(base, keep ? d.name : undefined)
    next.character = d.character
    replace(next, keep || !!get().copyOf, get().copyOf)
  }
}
export async function open(bytes: ArrayBuffer, filename: string) {
  const f = await unpack(bytes)
  if (f.kind === 'project') {
    if (!canReplace()) return
    if (f.formatVersion === '2.0') {
      replace(asCopy(f), true, filename || f.name + '.CltMProj')
      notify('Проект 2.0 открыт как новая копия. Сохраните её отдельно в формате 2.1.')
    } else replace(f)
  }
  if (f.kind === 'library') await install(f)
  if (f.kind === 'base') await useBase(f)
}
export function demo(base: BaseFile, starter: LibraryFile) {
  const d = fresh(base, 'Городской ритм')
  for (const it of starter.items.slice(0, 4)) add(d, starter, it)
  replace(d)
  choose(d.instances[0].id, 'front', '', false)
}
export async function boot() {
  const [base, starter] = (await Promise.all(
    [basePath, libPath].map(async (url) => unpack(await (await fetch(url)).arrayBuffer())),
  )) as [BaseFile, LibraryFile]
  let p: Preferences = get().prefs,
    custom: BaseFile | undefined,
    warning = ''
  const packs = [starter],
    recovery: Recovery[] = []
  try {
    p = (await load<Preferences>('preferences')) ?? p
    for (const k of p.libraries) {
      try {
        const a = await load<LibraryFile>('pack-' + k, 'catalog')
        if (a) packs.push(a)
      } catch {
        warning = 'Одна из библиотек не загрузилась'
      }
    }
    if (p.base) custom = await load<BaseFile>(p.base, true)
    for (const k of await recoverList()) {
      try {
        const a = await load<Recovery>(k, true)
        if (!a) continue
        const doc = parseProject(k.startsWith('cs-') ? a.doc : a)
        recovery.push(
          doc.formatVersion === '2.0'
            ? { doc: asCopy(doc), copyOf: doc.name + '.CltMProj' }
            : { doc, copyOf: a.copyOf },
        )
      } catch {
        warning = 'Одна из резервных копий повреждена'
      }
    }
  } catch {
    warning = 'Ошибка чтения локальных данных. Сохраните работу в отдельный файл.'
  }
  set({ base, starter, packs, prefs: p, recovery })
  if (custom) replace(fresh(custom))
  else demo(base, starter)
  if (recovery.length && ((await load<boolean>('resume21')) ?? (await load<boolean>('resume'))))
    set({ modal: 'recover' })
  if (warning) notify(warning)
}
