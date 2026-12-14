import { Asset } from './Asset'
import { useWardrobeRows } from './useWardrobeRows'
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import {
  Undo2,
  Redo2,
  Save,
  Download,
  ChevronDown,
  Plus,
  Search,
  Star,
  SlidersHorizontal,
  FolderOpen,
  FilePlus2,
  Check,
  Shirt,
  Import,
  X,
  PanelLeft,
  FileImage,
  CircleHelp,
  Settings2,
  Sparkles,
  LoaderCircle,
  LibraryBig,
  Menu,
  ImageIcon,
  UserRound,
  Columns2,
} from 'lucide-react'
import {
  activePacks,
  canReplace,
  confirmDownload,
  change,
  choose,
  demo,
  get,
  history,
  job,
  keyFor,
  open,
  newProject,
  saveProject,
  set,
  takeOff,
  toggle,
  useStudio,
  wear,
} from './store'
import { LookSwitcher } from './LookSwitcher'
import { desktop } from './files'
import { slots, directions } from './geometry'
import type { PackInfo, Slot } from './models'
import { Stage } from './Stage'
import { Inspector } from './Inspector'
import { Dialogs } from './Dialogs'
export function pick(accept: string, fn: (f: File) => void) {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = accept
  input.onchange = () => {
    const f = input.files?.[0]
    if (f) fn(f)
  }
  input.click()
}
export const openPicker = (accept = '.CltMProj,.CltMLib,.CltMBase') =>
  pick(accept, (f) => job('Открываю файл', async () => open(await f.arrayBuffer(), f.name)))
function Header({
  openBase,
  blocked,
}: {
  openBase: (button: HTMLButtonElement) => void
  blocked: boolean
}) {
  const s = useStudio(),
    [menu, toggleMenu] = useState(false)
  const m = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const dismiss = () => {
    toggleMenu(false)
    trigger.current?.focus({ preventScroll: true })
  }
  useEffect(() => {
    const close = (e: PointerEvent) => {
      if (!m.current?.contains(e.target as Node)) toggleMenu(false)
    }
    window.addEventListener('pointerdown', close)
    return () => window.removeEventListener('pointerdown', close)
  }, [])
  return (
    <header inert={blocked}>
      <div className="brand">
        <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
          <path fill="#aaa0ff" d="M1 8 16 1l15 7-15 7z" />
          <path fill="#8876ff" d="M1 12 16 19l15-7v6l-15 7-15-7z" />
          <path fill="#6554d8" d="m1 22 15 7 15-7v3l-15 7-15-7z" />
        </svg>
        Clothmaker
      </div>
      <div
        ref={m}
        className="file"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) toggleMenu(false)
        }}
        onKeyDown={(e) => {
          if (!menu) return
          // Keep the native button/Tab behavior, not the canvas shortcuts underneath.
          e.stopPropagation()
          if (e.key === 'Escape') {
            e.preventDefault()
            dismiss()
          } else if ((e.ctrlKey || e.metaKey) && ['KeyS', 'KeyN', 'KeyO'].includes(e.code))
            e.preventDefault()
        }}
      >
        <button
          ref={trigger}
          aria-expanded={menu}
          onClick={() => toggleMenu(!menu)}
          title="Меню проекта"
        >
          <Menu />
          <strong title={s.doc.name}>
            {s.doc.name}
            {s.doc !== s.saved ? ' *' : ''}
          </strong>
          <ChevronDown size={14} />
        </button>
        {menu && (
          <div className="popup" onClick={dismiss}>
            <button onClick={newProject}>
              <FilePlus2 />
              Новый проект<kbd>Ctrl N</kbd>
            </button>
            <button onClick={() => openPicker()}>
              <FolderOpen />
              Открыть файл<kbd>Ctrl O</kbd>
            </button>
            <button onClick={() => set({ modal: 'rename' })}>
              <FileImage />
              Переименовать
            </button>
            <button onClick={() => job('Сохраняю проект', () => saveProject(true))}>
              <Save />
              Сохранить как…
            </button>
            <button onClick={() => set({ modal: 'recover' })}>
              <Undo2 />
              Резервные копии
            </button>
            <hr />
            <button
              onClick={() => {
                if (canReplace()) demo(s.base, s.starter)
              }}
            >
              <Sparkles />
              Демо-образ
            </button>
            <button aria-haspopup="dialog" onClick={(e) => openBase(e.currentTarget)}>
              <ImageIcon />
              Манекен
            </button>
            <button onClick={() => set({ modal: 'library' })}>
              <LibraryBig />
              Библиотеки
            </button>
            <button onClick={() => set({ modal: 'help' })}>
              <CircleHelp />
              Справка
            </button>
          </div>
        )}
      </div>
      <div className="grow" />
      <button
        className="accent characterButton"
        aria-label="Персонаж"
        title="Персонаж"
        onClick={() => set({ modal: 'character' })}
      >
        <UserRound />
        <span>Персонаж</span>
      </button>
      <button
        className="icon"
        title="Отменить (Ctrl Z)"
        disabled={!s.past.length}
        onClick={() => history()}
      >
        <Undo2 />
      </button>
      <button
        className="icon"
        title="Повторить (Ctrl Y)"
        disabled={!s.future.length}
        onClick={() => history(false)}
      >
        <Redo2 />
      </button>
      <b />
      <button
        aria-label="Сохранить"
        title="Сохранить проект (Ctrl S)"
        onClick={() => job('Сохраняю проект', () => saveProject())}
      >
        <Save />
        <span>Сохранить</span>
      </button>
      <button className="border" onClick={() => set({ modal: 'export' })}>
        <Download />
        Экспорт
        <ChevronDown size={14} />
      </button>
      <button className="primary" onClick={() => set({ modal: 'creator' })}>
        <Plus />
        Создать пак
      </button>
    </header>
  )
}
// A transform replaces the instance but does not change what is worn.
// Keep identity and stacking order separate from the moving pixels.
const itemKey = (p: PackInfo, id: string) => p.packId + ':' + p.version + ':' + id
type Badge = { count: number; chosen: boolean; upper?: string }

function useWorn() {
  const links = useStudio(useShallow((s) => new Map(s.doc.instances.map((i) => [i.id, i.snapshotId]))))
  const snapshots = useStudio((s) => s.doc.snapshots)
  const rows = useStudio((s) => s.doc.rows)
  const selected = useStudio((s) => s.selected)
  return useMemo(() => {
    const keys = new Map(snapshots.map((a) => [a.id, itemKey(a.from, a.item.id)]))
    const worn = new Map<string, Badge>()
    const byInstance = new Map<string, Badge>()
    for (const [id, snapshot] of links) {
      const key = keys.get(snapshot)!
      const badge: Badge = worn.get(key) ?? { count: 0, chosen: false }
      badge.count++
      if (id === selected) badge.chosen = true
      worn.set(key, badge)
      byInstance.set(id, badge)
    }
    // Rows run bottom to top. Right-click removes the top copy, even
    // when it is hidden or the artist has moved another copy below it.
    for (const row of rows)
      if (row.kind === 'part') byInstance.get(row.instanceId)!.upper = row.instanceId
    return worn
  }, [links, snapshots, rows, selected])
}

const Wardrobe = memo(function Wardrobe() {
  const packs = useStudio(useShallow(activePacks))
  const multi = useStudio((s) => s.doc.formatVersion === '2.2')
  const favorites = useStudio((s) => s.prefs.favorites)
  const liked = useMemo(() => new Set(favorites), [favorites])
  const worn = useWorn()
  const [query, search] = useState(''),
    [fav, star] = useState(false),
    [slot, filter] = useState<Slot | ''>(''),
    [pack, select] = useState(''),
    [tag, tags] = useState(''),
    [show, more] = useState(false)
  // A missing option looks like “all” in the native select. Clear only the
  // unavailable pack, never a valid pack with zero matching items.
  const stalePack = pack && !packs.some((p) => keyFor(p) === pack)
  if (stalePack) select('')
  const data = useMemo(
    () =>
      packs
        .filter((p) => !pack || keyFor(p) === pack)
        .flatMap((p) =>
          p.items.map((it) => ({
            p,
            it,
            k: keyFor(p) + it.id,
            searchText: [it.name, slots[it.slot], ...it.tags].join(' ').toLowerCase(),
          })),
        ),
    [packs, pack],
  )
  const allTags = useMemo(() => Array.from(new Set(data.flatMap((x) => x.it.tags))), [data])
  // Wait for the fallback pack list; it may still offer the selected style.
  if (!stalePack && tag && !allTags.includes(tag)) tags('')
  const list = useMemo(() => {
    const needle = query.toLowerCase().trim()
    return data.filter(
      ({ it, k, searchText }) =>
        (!slot || it.slot === slot) &&
        (!tag || it.tags.includes(tag)) &&
        (!fav || liked.has(k)) &&
        searchText.includes(needle),
    )
  }, [data, slot, tag, fav, liked, query])
  const grid = useWardrobeRows(list)
  useLayoutEffect(() => {
    grid.ref.current?.scrollTo(0, 0)
  }, [query, fav, slot, tag, pack])
  return (
    <aside className="left">
      <div className="row heading">
        <h2>Гардероб</h2>
        <small className="counter">{list.length}</small>
        <div className="grow" />
        {multi && (
          <button
            className="icon accent compareButton"
            title="Сравнить образы"
            aria-label="Сравнить образы"
            aria-haspopup="dialog"
            onClick={() => set({ modal: 'compare' })}
          >
            <Columns2 />
            <span>Сравнить</span>
          </button>
        )}
        <button title="Избранное" className={'icon ' + (fav ? 'accent' : '')} onClick={() => star(!fav)}>
          <Star fill={fav ? 'currentColor' : 'none'} />
        </button>
      </div>
      <LookSwitcher />
      <div className="search">
        <Search />
        <input placeholder="Найти вещь" value={query} onChange={(e) => search(e.target.value)} />
        {query && (
          <button className="mini" onClick={() => search('')}>
            <X />
          </button>
        )}
        <button
          title="Фильтры"
          className={'icon ' + (show || tag ? 'accent' : '')}
          onClick={() => more(!show)}
        >
          <SlidersHorizontal />
        </button>
      </div>
      <div className="chips">
        {(
          [
            '',
            'torso',
            'legs',
            'feet',
            'head',
            'neck',
            'back',
            ...(show ? ['arms', 'hands'] : []),
          ] as const
        ).map((k) => (
          <button key={k} className={slot === k ? 'on' : ''} onClick={() => filter(k as Slot)}>
            {k ? slots[k as Slot] : 'Все'}
          </button>
        ))}
      </div>
      {show && (
        <div className="row filter">
          <select value={tag} onChange={(e) => tags(e.target.value)}>
            <option value="">Все стили</option>
            {allTags.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <button
            title="Сбросить"
            className="icon"
            onClick={() => {
              tags('')
              filter('')
              more(false)
            }}
          >
            <X />
          </button>
        </div>
      )}
      <div
        className="cards"
        ref={grid.ref}
        style={grid.style}
        role={list.length ? 'list' : undefined}
        aria-label={list.length ? 'Вещи в гардеробе' : undefined}
      >
        {grid.indices.map((index) => {
          const { p, it, k } = list[index]
          const badge = worn.get(itemKey(p, it.id))
          const favorite = liked.has(k)
          return (
            <div
              key={k}
              {...grid.card(index)}
              className={'card ' + (badge ? 'worn' : '') + ' ' + (badge?.chosen ? 'chosen' : '')}
              onContextMenu={(e) => {
                e.preventDefault()
                if (badge?.upper) takeOff(badge.upper)
              }}
            >
              <button
                className="cardBody"
                title={it.name + ' • ' + it.tags.join(' / ')}
                onClick={() => wear(p, it)}
              >
                <Asset loading="lazy" asset={it.thumb} alt="" />
                <span>{it.name}</span>
              </button>
              {badge && <em>{badge.count > 1 ? '×' + badge.count : <Check />}</em>}
              <button
                title="В избранное"
                className={'favorite ' + (favorite ? 'liked' : '')}
                onClick={() => toggle('favorites', k)}
              >
                <Star fill={favorite ? 'currentColor' : 'none'} />
              </button>
            </div>
          )
        })}
        {!list.length && (
          <div className="empty">
            <Shirt /> {packs.length ? 'Нет подходящих вещей' : 'Для этой базы пока нет вещей'}
            <button
              onClick={() => {
                search('')
                select('')
                tags('')
                filter('')
                star(false)
                if (!packs.length) set({ modal: 'creator' })
              }}
            >
              {packs.length ? 'Сбросить фильтры' : 'Добавить вещь'}
            </button>
          </div>
        )}
      </div>
      <section className="bottom">
        <div className="row">
          <select title="Библиотеки" value={pack} onChange={(e) => select(e.target.value)}>
            <option value="">Все библиотеки ({packs.length})</option>
            {packs.map((p) => (
              <option key={keyFor(p)} value={keyFor(p)}>
                {p.name}
              </option>
            ))}
          </select>
          <button title="Библиотеки" className="icon" onClick={() => set({ modal: 'library' })}>
            <Settings2 />
          </button>
        </div>
        <button className="border wide" onClick={() => openPicker('.CltMLib')}>
          <Import />
          Импорт библиотеки
        </button>
      </section>
    </aside>
  )
})
function shortcuts(e: KeyboardEvent) {
  const s = get()
  const el = e.target as HTMLElement
  if (!s.doc || e.isComposing || e.defaultPrevented) return
  if (s.busy) {
    if (['Tab', 'Space', 'Enter'].includes(e.code) || ((e.ctrlKey || e.metaKey) && e.code === 'KeyS'))
      e.preventDefault()
    return
  }
  const ctrl = e.ctrlKey || e.metaKey
  const editing = /INPUT|SELECT|TEXTAREA/.test(el.tagName) || el.isContentEditable
  if (e.code === 'Escape') {
    if (s.modal) {
      set({ modal: '' })
      return
    }
    if (editing) return
    if (s.tool !== 'move') set({ tool: 'move' })
    else choose('')
    return
  }
  if (s.modal) {
    if (ctrl && ['KeyS', 'KeyN', 'KeyO'].includes(e.code)) {
      e.preventDefault()
      if (e.code === 'KeyS' && (s.modal === 'character' || s.modal === 'sheet'))
        void job('Сохраняю проект', () => saveProject(e.shiftKey))
    }
    return
  }
  // Arrow keys belong to the native outfit list. Saving and undoing a look
  // change must still work without moving focus back onto the canvas.
  const outfitCommand =
    ctrl && !e.altKey && el.matches('select[data-outfit]') && ['KeyS', 'KeyZ', 'KeyY'].includes(e.code)
  if (!outfitCommand && editing) return
  if (e.code === 'Tab') {
    if (!ctrl && !e.shiftKey && !e.altKey && el.matches('.stage')) {
      e.preventDefault()
      set({ collapsed: !s.collapsed })
    }
    return
  }
  const dx = e.code === 'ArrowRight' ? 1 : e.code === 'ArrowLeft' ? -1 : 0,
    dy = e.code === 'ArrowUp' ? -1 : e.code === 'ArrowDown' ? 1 : 0
  if (ctrl) {
    if (e.code === 'KeyS') job('Сохраняю проект', () => saveProject(e.shiftKey))
    else if (e.code === 'KeyZ' || e.code === 'KeyY') history(e.code === 'KeyZ' && !e.shiftKey)
    else if (e.code === 'KeyO') openPicker()
    else if (e.code === 'KeyN') {
      newProject()
    } else return
  } else if (dx || dy) {
    change((i) => {
      if (i.locked || !i.transforms[s.focus]) return
      for (const v of directions) {
        const t = i.transforms[v]
        if (t && (i.linked || s.focus === v)) {
          t.dx += dx * (e.shiftKey ? 10 : 1) * (s.mirror ? -1 : 1)
          t.dy += dy * (e.shiftKey ? 10 : 1)
        }
      }
    })
  } else if (e.code === 'Delete' || e.code === 'Backspace') takeOff()
  else if (!e.altKey && !e.shiftKey && !e.repeat) {
    if (e.code === 'KeyH') set({ mirror: !s.mirror })
    if (e.code === 'KeyS') set({ mode: s.mode === 'silhouette' ? 'color' : 'silhouette' })
    if (e.code === 'KeyV') set({ mode: s.mode === 'tone' ? 'color' : 'tone' })
    if (e.code === 'Slash') set({ modal: 'help' })
    return
  }
  e.preventDefault()
}
export function App() {
  const s = useStudio()
  // A native compare dialog already makes the rest of the window inert.
  const blocked = !!s.busy || (!!s.modal && s.modal !== 'compare')
  const origin = useRef<HTMLElement | null>(null)
  const openBase = (button: HTMLButtonElement) => {
    origin.current = button
    set({ modal: 'base' })
  }
  useLayoutEffect(() => {
    // The popup entry unmounts immediately; use the project title for that
    // path and for file imports. Inspector controls remain mounted.
    if (s.modal === 'base') {
      if (!origin.current?.isConnected)
        origin.current = document.querySelector<HTMLButtonElement>('header .file > button')
    } else if (!s.busy && !s.modal && origin.current) {
      origin.current.focus({ preventScroll: true })
      origin.current = null
    }
  }, [s.modal, s.busy])
  useEffect(() => {
    const before = (e: BeforeUnloadEvent) => {
      if (get().doc !== get().saved && !desktop) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    const close = desktop?.onClose(() => {
        if (!get().busy) set({ modal: 'close' })
      }),
      opened = desktop?.onOpen((name, bytes) => {
        void job('Открываю файл', () => open(new Uint8Array(bytes).buffer, name))
      })
    // Capture the opener before React makes it inert. A transition inside
    // a dialog (e.g. Character → Sheet) must not replace the original opener.
    const unsubscribe = useStudio.subscribe(({ modal }, previous) => {
      if (!modal || previous.modal || ['base', 'looks', 'compare'].includes(modal)) return
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body)
        origin.current = active.closest('.popup')
          ? document.querySelector('header .file > button')
          : active
    })
    desktop?.ready()
    window.addEventListener('keydown', shortcuts)
    window.addEventListener('beforeunload', before)
    return () => {
      window.removeEventListener('keydown', shortcuts)
      window.removeEventListener('beforeunload', before)
      unsubscribe()
      close?.()
      opened?.()
    }
  }, [])
  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        const f = e.dataTransfer.files[0]
        if (f) job('Открываю файл', async () => open(await f.arrayBuffer(), f.name))
      }}
    >
      <Header openBase={openBase} blocked={blocked} />
      <div className="workspace" inert={blocked}>
        {!s.collapsed && <Wardrobe />}
        <Stage />
        {!s.collapsed && <Inspector openBase={openBase} />}
      </div>
      <footer inert={blocked}>
        <button onClick={() => set({ collapsed: !s.collapsed })} title="Свернуть панели (Tab)">
          <PanelLeft />
          {s.collapsed ? 'Показать панели' : 'Панели'}
        </button>
        <b />
        <span>ЛКМ · добавить</span>
        <span>ПКМ · убрать</span>
        <span>Пробел · переместить холст</span>
        <div className="grow" />
        {s.downloaded === s.doc && s.doc !== s.saved ? (
          <button className="accent" onClick={() => job('Подтверждение', confirmDownload)}>
            <Check /> Файл скачан
          </button>
        ) : (
          <>
            <i />
            {s.doc.formatVersion === '2.2' ? '2.2 · ' + (s.doc.otherLooks.length + 1) + ' обр. · ' : ''}
            {s.copyOf ? 'Копия · 2.1' : s.doc !== s.saved ? 'Есть изменения' : 'Готово'}
          </>
        )}
        <b />
        <button onClick={() => set({ modal: 'help' })}>
          <CircleHelp />
          Справка
        </button>
      </footer>
      {s.modal && <Dialogs />}
      {s.busy && (
        <div className="veil busy" role="status">
          <div>
            <LoaderCircle />
            {s.busy}
          </div>
        </div>
      )}
      {s.message && (
        <button
          className="toast"
          inert={!!s.busy}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => set({ message: '' })}
        >
          {s.message}
          <X />
        </button>
      )}
    </div>
  )
}
