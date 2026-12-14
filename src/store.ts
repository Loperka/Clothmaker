import { create as zustand } from 'zustand'
import { produce } from 'immer'
import type { BaseFile, ProjectFile, LibraryFile, Item, Instance, View, Transform } from './models'
import { load, persist, desktop, save, forget, suggestedName } from './files'
import { unpack, pack, ext, parseProject, validateNamedRecovery } from './archive'
import { id, raster, create, fit } from './images'
import { fresh, add, remove, compatible, asCopy } from './scene'
import { activate, asNamedCopy, duplicateScene, maxLooks } from './looks'
import { roundedHands } from './fit'
import { hasCharacter } from './character'
import type { PortraitStyle } from './emotionSketches'
import { lookup, compose, type Mode } from './render'
import { directions, delta } from './geometry'
import basePath from './data/Forma.CltMBase?url&inline'
import libPath from './data/Kontur.CltMLib?url&inline'
export type Modal =
  | 'library'
  | 'libraryBase'
  | 'creator'
  | 'export'
  | 'character'
  | 'sheet'
  | 'base'
  | 'close'
  | 'help'
  | 'recover'
  | 'rename'
  | 'looks'
  | 'compare'
  | ''
export type Tool = 'move' | 'erase' | 'restore'
type Preferences = { off: string[]; favorites: string[]; libraries: string[]; base?: string }
type Recovery = { doc: ProjectFile; copyOf?: string; sourceFile?: string }
const recentFirst = (a: Recovery, b: Recovery) => b.doc.savedAt.localeCompare(a.doc.savedAt)
interface State {
  doc: ProjectFile
  saved?: ProjectFile
  ownsTarget: boolean
  copyOf?: string
  sourceFile?: string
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
  pendingLibrary?: LibraryFile
  base: BaseFile
  starter: LibraryFile
  zoom: number
  pan: { x: number; y: number }
  recovery: Recovery[]
  currentSession: string
  sketchFace?: Required<PortraitStyle>
}
export const useStudio = zustand<State>(() => ({
  doc: null!,
  ownsTarget: false,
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
  const focused = document.activeElement
  const modal = get().modal
  set({ busy: label })
  try {
    return await fn()
  } catch (e) {
    console.error(e)
    notify(e instanceof Error ? e.message : String(e))
  } finally {
    set({ busy: '' })
    // Toggling inert temporarily blurs even a focused outfit selector.
    queueMicrotask(() => {
      if (
        focused instanceof HTMLElement &&
        focused.isConnected &&
        get().modal === modal &&
        !get().busy &&
        document.activeElement === document.body
      )
        focused.focus({ preventScroll: true })
    })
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
type Version = ProjectFile['formatVersion']
async function recoveryMeta(version: Version, field: 'history' | 'resume') {
  const data = await load<unknown>(field + (version === '2.2' ? '22' : '21'))
  // Only an absent 2.1 key can inherit the old 2.0 data. JSON null is corrupt.
  return data === undefined && version === '2.1' ? load<unknown>(field) : data
}
async function recoverList(version: Version): Promise<string[]> {
  const value = await recoveryMeta(version, 'history')
  if (value === undefined) return []
  if (
    !Array.isArray(value) ||
    new Set(value).size !== value.length ||
    !value.every(
      (key) =>
        typeof key === 'string' &&
        /^[a-zA-Z0-9-]{1,140}$/.test(key) &&
        key.startsWith('cs22-') === (version === '2.2'),
    )
  )
    throw Error('Некорректный список автокопий ' + version)
  return value
}
async function shouldResume(version: Version) {
  const value = await recoveryMeta(version, 'resume')
  if (value !== undefined && typeof value !== 'boolean')
    throw Error('Некорректная настройка восстановления ' + version)
  return value === true
}
function stopTimer() {
  clearTimeout(auto)
  clearTimeout(maxWait)
  auto = maxWait = 0
}
export function archiveSession() {
  stopTimer()
  const { doc, saved, currentSession, copyOf, sourceFile } = get()
  if (!doc || doc === saved) return queue
  queue = queue
    .then(async () => {
      const multi = doc.formatVersion === '2.2'
      const prefix = multi ? 'cs22-' : 'cs-'
      const r = prefix + currentSession + '-' + Date.now()
      const snapshot = { doc: { ...doc, savedAt: new Date().toISOString() }, copyOf, sourceFile }
      // Never replace an unreadable index or prune any of its original entries.
      const prev = await recoverList(doc.formatVersion)
      await persist(r, snapshot, true)
      await persist(multi ? 'history22' : 'history21', [r, ...prev.slice(0, 2)])
      const { recovery } = get()
      const same = recovery.filter((r) => r.doc.formatVersion === doc.formatVersion)
      const others = recovery.filter((r) => r.doc.formatVersion !== doc.formatVersion)
      set({ recovery: [snapshot, ...same.slice(0, 2), ...others].sort(recentFirst) })
      await persist(multi ? 'resume22' : 'resume21', true)
      for (const key of prev.slice(2)) if (key.startsWith(prefix)) await forget(key)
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
// Only the full sheet may fall back to another drawing of the selected item.
// A single camera with no drawing shows the empty state in Properties.
function editFocus(key: string, camera: State['view'], preferred: View) {
  if (camera !== 'all') return camera
  const inst = get().doc.instances.find((i) => i.id === key)
  if (inst && !inst.transforms[preferred]) return directions.find((v) => inst.transforms[v]) ?? preferred
  return preferred
}
export function choose(key: string, v?: View, detail = '', frame = true) {
  const s = get(),
    focus = editFocus(key, s.view, v ?? s.focus)
  set({ selected: key, focus, detail, framed: !!key && frame, tool: 'move' })
}
export async function dismissRecovery(
  version: ProjectFile['formatVersion'] | 'all' = get().doc.formatVersion,
) {
  await queue
  if (version !== '2.2') await persist('resume21', false)
  if (version !== '2.1') await persist('resume22', false)
}
export function replace(
  doc: ProjectFile,
  dirty = false,
  copyOf?: string,
  options: { sourceFile?: string; keepTarget?: boolean } = {},
) {
  stopTimer()
  if (!options.keepTarget) void desktop?.reset()
  set({
    doc,
    saved: dirty ? undefined : doc,
    ownsTarget: !!options.keepTarget,
    copyOf,
    sourceFile: options.sourceFile,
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
    sketchFace: undefined,
  })
  schedule()
}
export function edit(fn: (d: ProjectFile) => void, baseline?: ProjectFile, transient = false) {
  const s = get()
  // Never apply an old slider/transform baseline to a different outfit.
  if (
    baseline &&
    (baseline.projectId !== s.doc.projectId ||
      (baseline.formatVersion === '2.2' &&
        (s.doc.formatVersion !== '2.2' || s.doc.activeLook.id !== baseline.activeLook.id)))
  )
    return
  const base = baseline ?? s.doc,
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
  if (get().busy) return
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
    focus: editFocus(get().selected, v, get().focus),
    zoom: 1,
    pan: { x: 0, y: 0 },
    detail: '',
    tool: 'move',
  })
}
export async function install(a: LibraryFile, newBase?: BaseFile) {
  const key = keyFor(a)
  const source = get()
  if (source.packs.some((p) => keyFor(p) === key))
    throw Error('Эта версия уже есть в гардеробе. Для изменений выберите новую версию.')
  if (newBase) {
    // Only the explicit action in the mismatch dialog can start a new project.
    if (
      source.modal !== 'libraryBase' ||
      source.pendingLibrary !== a ||
      source.saved !== source.doc ||
      !compatible(a, newBase)
    )
      return
  } else if (!compatible(a, source.doc.base)) {
    if (source.modal && source.modal !== 'library')
      return notify('Закройте текущее окно и откройте библиотеку повторно.')
    // Escape, the backdrop and the close button all drop the pending import.
    // No files or preferences are written while a choice is outstanding.
    const release = useStudio.subscribe(({ modal }) => {
      if (modal === 'libraryBase') return
      release()
      set({ pendingLibrary: undefined })
    })
    set({ pendingLibrary: a, modal: 'libraryBase', message: '' })
    return
  }
  await persist('pack-' + key, a, true)
  const valid = () => current(source) && (!newBase || get().pendingLibrary === a)
  if (!valid()) return
  // Only surface the pack after the catalogue write succeeds. In particular,
  // failed storage must never close the current project or reset its undo.
  const next = { ...get().prefs, libraries: [...get().prefs.libraries, key] }
  await persist('preferences', next)
  set({ prefs: next, packs: [...get().packs, a] })
  if (newBase && valid()) replace(fresh(newBase))
  notify('В гардероб добавлено вещей: ' + a.items.length)
}
export async function uninstall(a: LibraryFile) {
  if (!confirm('Удалить «' + a.name + '» ' + a.version + ' из гардероба?')) return
  const k = keyFor(a)
  await prefs({ libraries: get().prefs.libraries.filter((p) => p !== k) })
  await forget('pack-' + k)
  set({ packs: get().packs.filter((p) => keyFor(p) !== k) })
}
export const baseFileName = (base: BaseFile) =>
  roundedHands(base) ? base.name + ' ' + base.version : base.name

// Generic archive exports cannot bind or reuse a project destination.
export async function saveArchive(a: BaseFile | LibraryFile) {
  const name = a.kind === 'base' ? baseFileName(a) : a.name
  return save(name + '.' + ext[a.kind], await pack(a))
}
type Source = Pick<State, 'doc' | 'currentSession'>
function current({ doc, currentSession }: Source) {
  return get().doc === doc && get().currentSession === currentSession
}
async function writeProject(source: Source, file: ProjectFile, reuse: boolean, copyOf?: string) {
  // The session or the document can change during preview generation or in
  // the packing worker. Neither a normal save nor a separate copy may then reach IPC.
  if (!current(source)) return false
  const bytes = await pack(file)
  if (!current(source)) {
    notify('Проект изменился. Сохраните его ещё раз.')
    return false
  }
  const written = await save(
    file.name + '.' + ext.project,
    bytes,
    reuse && get().ownsTarget,
    copyOf,
    file.formatVersion === '2.2' || roundedHands(file.base),
  )
  // Main invalidates a reset via its generation. Same-session edits have
  // no native reset: in that case explicitly drop the now-stale path here.
  if (!written) return false
  if (!current(source)) return staleWrite()
  return true
}
// A successful Electron write has already changed the native target. If the
// source changed, never let a later Ctrl+S reuse that path for another file.
async function staleWrite() {
  set({ ownsTarget: false })
  await desktop?.reset()
  notify('Во время записи проект изменился. Проверьте копию и сохраните текущий проект ещё раз.')
  return false
}
async function savedProject(source: Source) {
  if (!current(source)) return false
  set({ saved: source.doc, downloaded: undefined, copyOf: undefined, ownsTarget: !!desktop })
  schedule()
  await dismissRecovery(source.doc.formatVersion)
  return current(source) && get().saved === source.doc
}
export async function confirmDownload() {
  const { downloaded, doc, currentSession } = get()
  if (!desktop && downloaded === doc) await savedProject({ doc, currentSession })
}
export function switchLook(id: string) {
  const { doc, busy } = get()
  if (busy || doc.formatVersion !== '2.2' || doc.activeLook.id === id) return
  edit((d) => {
    if (d.formatVersion === '2.2') activate(d, id)
  })
  choose('')
}

export async function duplicateLook(name: string) {
  const { doc, currentSession } = get()
  if (doc.formatVersion !== '2.2' || doc.otherLooks.length + 1 >= maxLooks) return
  const next = duplicateScene(doc, name)
  const updated = produce(doc, (d) => {
    d.otherLooks.push(next)
    activate(d, next.id)
  })
  // A repeated snapshot's metadata still counts against project.json's size
  // limit. Don't create a new look if the resulting archive cannot be saved.
  await pack(updated)
  if (!current({ doc, currentSession })) return
  edit((d) => {
    Object.assign(d, updated)
  })
  choose('')
  set({ modal: '' })
}

export type ProjectCopy = { source: Source; copy: ProjectFile; suggested: string }

export async function openProjectCopy({ source, copy }: ProjectCopy) {
  if (!current(source)) return staleWrite()
  // This is the only project boundary. In Electron, keep the target that
  // was just created by writeAtomic; never reuse the pre-conversion path.
  replace(copy, false, undefined, { keepTarget: !!desktop })
  await dismissRecovery(source.doc.formatVersion)
}

export async function saveNamedCopy(first: string, second: string) {
  const { doc } = get()
  if (doc.formatVersion === '2.1') return saveCopy(asNamedCopy(doc, first, second))
}

export async function saveHandCopy(base: BaseFile) {
  const { doc } = get()
  if (roundedHands(doc.base) || !roundedHands(base) || !compatible(doc.base, base)) return
  return saveCopy({
    ...doc,
    projectId: id(),
    // Keep the variant visible even when the narrow title truncates the end.
    name:
      'Кисти · ' +
      doc.name
        .slice(0, 172)
        .replace(/[\uD800-\uDBFF]$/, '')
        .trimEnd(),
    base,
  })
}

async function saveCopy(next: ProjectFile) {
  const { doc, currentSession, copyOf, sourceFile } = get()
  const source = { doc, currentSession }
  const copy = await withPreview(next)
  const original = copyOf || sourceFile || doc.name + '.CltMProj'
  const saved = await writeProject(source, copy, false, original)
  if (!saved) return
  if (!current(source)) {
    await staleWrite()
    return
  }
  // A browser download is a request, not proof of a successful save.
  // Until confirmation even the original editor history stays untouched.
  const result = { source, copy, suggested: suggestedName(copy.name + '.' + ext.project, original) }
  if (!desktop) return result
  await openProjectCopy(result)
}

async function withPreview<T extends ProjectFile>(doc: T): Promise<T> {
  const t = create(600, 340)
  fit(t, await compose(doc), 0, 0, 600, 340)
  return { ...doc, preview: await raster(t, true), savedAt: new Date().toISOString() }
}
export async function saveProject(as = false) {
  const { doc, currentSession, copyOf } = get()
  const source = { doc, currentSession }
  const saved = await writeProject(source, await withPreview(doc), !as && !copyOf, copyOf)
  if (!saved) return false
  if (!current(source)) return staleWrite()
  if (!desktop) {
    set({ downloaded: doc })
    notify(
      get().saved === doc
        ? 'Загрузка запрошена. Проверьте файл в загрузках браузера.'
        : 'Проверьте загрузки браузера. Если файл появился, нажмите «Файл скачан».',
    )
    return get().saved === doc
  }
  if (!(await savedProject(source)) || !current(source)) return staleWrite()
  notify('Проект сохранён')
  return true
}
export function canReplace() {
  return get().doc === get().saved || confirm('Заменить весь проект без сохранения изменений?')
}
export function newProject() {
  const { doc, base } = get()
  if (canReplace()) replace(fresh(roundedHands(doc.base) ? base : doc.base))
}

export async function useBase(base: BaseFile) {
  const d = get().doc
  // Opening the optional .CltMBase (including via drop) must not bypass
  // Save As, change the next startup base, or replace a custom project.
  if (roundedHands(base)) {
    if (roundedHands(d.base)) return notify('В этом проекте уже используется новый контур кистей.')
    if (!compatible(d.base, base))
      return notify('Новый контур подходит только для «Формы 01». Проект не изменён.')
    if (get().modal && get().modal !== 'base')
      return notify('Новый контур доступен только в отдельной копии через меню «Манекен».')
    // The chooser already explains the copy. A second notice would cover
    // the import and restore buttons at the minimum window height.
    set({ modal: 'base', message: '' })
    return
  }
  const changed = !compatible(d.base, base)
  if (changed && d.formatVersion === '2.2') {
    notify('Для другого манекена создайте новый проект. Образы остались без изменений.')
    return
  }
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
  if (
    changed &&
    d.instances.length &&
    !confirm('База отличается. Начать новый проект с пустыми слоями?')
  )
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
  if (get().modal === 'libraryBase') return notify('Завершите или отмените установку библиотеки.')
  const f = await unpack(bytes)
  if (f.kind === 'project') {
    if (!canReplace()) return
    if (f.formatVersion === '2.0') {
      replace(asCopy(f), true, filename || f.name + '.CltMProj')
      notify('Проект 2.0 открыт как новая копия. Сохраните её отдельно в формате 2.1.')
    } else replace(f, false, undefined, { sourceFile: filename })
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
    custom: BaseFile | undefined
  const warnings = new Set<string>()
  const packs = [starter],
    recovery: Recovery[] = []
  try {
    p = (await load<Preferences>('preferences')) ?? p
    for (const k of p.libraries) {
      try {
        const a = await load<LibraryFile>('pack-' + k, 'catalog')
        if (a) packs.push(a)
      } catch {
        warnings.add('Одна из библиотек не загрузилась')
      }
    }
    if (p.base) custom = await load<BaseFile>(p.base, true)
  } catch {
    warnings.add('Ошибка чтения локальных данных. Сохраните работу в отдельный файл')
  }

  // A damaged index or flag cannot stop startup or hide the other format.
  let resume = false
  for (const version of ['2.2', '2.1'] as const) {
    let keys: string[]
    try {
      keys = await recoverList(version)
    } catch {
      warnings.add(
        'Не удалось прочитать список автокопий ' + version + '. Сохраните работу в отдельный файл',
      )
      continue
    }
    const before = recovery.length
    for (const k of keys) {
      try {
        const a = await load<Recovery>(k, true)
        if (!a) throw Error('Автокопия не найдена')
        const doc = parseProject(version === '2.2' || k.startsWith('cs-') ? a.doc : a)
        if ((doc.formatVersion === '2.2') !== (version === '2.2'))
          throw Error('Неверная версия автокопии')
        if (doc.formatVersion === '2.2') await validateNamedRecovery(doc)
        recovery.push(
          doc.formatVersion === '2.0'
            ? { doc: asCopy(doc), copyOf: doc.name + '.CltMProj' }
            : { doc, copyOf: a.copyOf, sourceFile: a.sourceFile },
        )
      } catch {
        warnings.add('Одна из резервных копий повреждена')
      }
    }
    if (recovery.length === before) continue
    try {
      if (await shouldResume(version)) resume = true
    } catch {
      warnings.add(
        'Не удалось прочитать настройку восстановления ' + version + '. Проверьте доступные автокопии',
      )
      resume = true
    }
  }
  recovery.sort(recentFirst)
  set({ base, starter, packs, prefs: p, recovery })
  if (custom) replace(fresh(custom))
  else demo(base, starter)
  if (resume) set({ modal: 'recover' })
  if (warnings.size) notify([...warnings].join('. '))
}
