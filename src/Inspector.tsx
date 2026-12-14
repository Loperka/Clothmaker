import { Asset } from './Asset'
import { keepDialogFocus } from './CopyDialog'
import React, { useState, useRef } from 'react'
import {
  ChevronRight,
  Eye,
  EyeOff,
  RotateCcw,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  Layers2,
  ImageIcon,
  FlipHorizontal2,
  FlipVertical2,
  LockKeyhole,
  LockKeyholeOpen,
  Unlink,
  Link2,
  Brush,
  Eraser,
  PersonStanding,
  Settings2,
  ChevronLeft,
  X,
} from 'lucide-react'
import {
  change,
  choose,
  duplicate,
  edit,
  get,
  job,
  notify,
  set,
  takeOff,
  transformTo,
  useStudio,
} from './store'
import { info, lookup } from './render'
import { directions, neutral, names, clamp } from './geometry'
import { crossBody, moveGroup, reorder, simplePlane } from './scene'
import { create, encode, ctx, image } from './images'
import { desktop } from './files'
import type { Photo, ProjectFile, Instance } from './models'
export function Square({
  color,
  onClick,
  title,
}: {
  color: string
  onClick: () => void
  title?: string
}) {
  return (
    <button title={title || color} style={{ background: color }} className="swatch" onClick={onClick} />
  )
}
export function refs(d: ProjectFile, selected?: string) {
  const ids = new Set(
    d.instances
      .filter((i) =>
        selected !== undefined
          ? i.id === selected
          : i.visible &&
            i.opacity > 0 &&
            d.rows.some((r) => r.kind === 'part' && r.instanceId === i.id && r.visible),
      )
      .map((i) => i.snapshotId),
  )
  return d.snapshots
    .filter((s) => ids.has(s.id))
    .flatMap((s) => s.item.photos.map((p) => ({ ...p, item: s.item.name })))
}
export function palette(d: ProjectFile) {
  // A zone remains in the outfit while any visible part uses it, in any view.
  const used = new Map<string, Set<string>>()
  for (const row of d.rows) {
    if (row.kind !== 'part' || !row.visible) continue
    const { i, p } = info(d, row)
    if (!i.visible || i.opacity <= 0 || p.art.mode !== 'ink') continue
    const zones = used.get(i.id) ?? new Set<string>()
    for (const fill of p.art.fills) zones.add(fill.zoneId)
    used.set(i.id, zones)
  }

  // Preserve item/zone order and the original HEX spelling, before HSL.
  const colors = new Map<string, string>()
  for (const i of d.instances) {
    const zones = used.get(i.id)
    if (!zones?.size) continue
    for (const z of lookup(d, i).zones) {
      if (!zones.has(z.id)) continue
      const color = i.colors[z.id] || z.defaultColor
      const key = color.toUpperCase()
      if (!colors.has(key)) colors.set(key, color)
    }
  }
  return [...colors.values()]
}
async function copyPhoto(p: Photo) {
  const pic = await image(p.image),
    c = create(pic.width, pic.height)
  ctx(c).drawImage(pic, 0, 0)
  const b = await encode(c)
  if (desktop) await desktop.photo(new Uint8Array(await b.arrayBuffer()))
  else await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })])
  notify('Фотография скопирована')
}
function Photos({
  items,
  one,
  filter,
}: {
  items: ReturnType<typeof refs>
  one: boolean
  filter: (selectedOnly: boolean) => void
}) {
  const [index, select] = useState(-1)
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const current = items[index]
  const isOpen = !!current
  const step = (delta: number) => select((index + items.length + delta) % items.length)
  React.useLayoutEffect(() => {
    const node = dialog.current
    if (!isOpen || !node) {
      trigger.current?.focus({ preventScroll: true })
      trigger.current = null
      return
    }
    node.showModal()
    const release = keepDialogFocus(node)
    return () => {
      release()
      node.close()
    }
  }, [isOpen])
  return (
    <div className="photos">
      <div className="seg">
        <button className={!one ? 'on' : ''} onClick={() => filter(false)}>
          Все вещи
        </button>
        <button className={one ? 'on' : ''} onClick={() => filter(true)}>
          Выбранная
        </button>
      </div>
      {!items.length && (
        <div className="empty">
          <ImageIcon />У вещей нет фотографий. Добавьте фото ткани или кроя при создании своей вещи.
          <button className="border" onClick={() => set({ modal: 'creator' })}>
            Добавить вещь
          </button>
        </div>
      )}
      {items.map((p, j) => (
        <section key={j}>
          <button
            className="photoTrigger"
            aria-haspopup="dialog"
            aria-label={'Открыть фото: ' + p.item + ', ' + (j + 1)}
            onClick={(e) => {
              trigger.current = e.currentTarget
              select(j)
            }}
          >
            <Asset asset={p.image} alt={p.caption} />
          </button>
          <strong>{p.item}</strong>
          <p>{p.caption}</p>
          <small>
            {p.material} {p.source}
          </small>
          <button onClick={() => job('Копирую', () => copyPhoto(p))}>
            <Copy />
            Копировать
          </button>
        </section>
      ))}
      {current && (
        <dialog
          className="veil photo"
          ref={dialog}
          aria-label={'Референс: ' + current.item}
          onCancel={() => select(-1)}
          onClick={(e) => {
            if (e.target === e.currentTarget) select(-1)
          }}
          onDrop={(e) => {
            e.preventDefault()
            e.stopPropagation()
          }}
          onKeyDown={(e) => {
            // Let the focus trap handle Tab, never forward edits to the scene.
            if (e.key === 'Tab') return
            e.stopPropagation()
            if ((e.ctrlKey || e.metaKey) && ['KeyS', 'KeyO', 'KeyN'].includes(e.code)) e.preventDefault()
            if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
              e.preventDefault()
              step(e.key === 'ArrowRight' ? 1 : -1)
            }
          }}
        >
          <button className="icon photoClose" aria-label="Закрыть" onClick={() => select(-1)}>
            <X />
          </button>
          <button aria-label="Предыдущее фото" onClick={() => step(-1)}>
            <ChevronLeft />
          </button>
          <Asset
            asset={current.image}
            alt={current.caption || current.item}
            onClick={() => select(-1)}
          />
          <button aria-label="Следующее фото" onClick={() => step(1)}>
            <ChevronRight />
          </button>
        </dialog>
      )}
    </div>
  )
}
function Field({
  label,
  value,
  on,
  min = -100000,
  max = 100000,
}: {
  label: string
  value: number
  on: (v: number) => void
  min?: number
  max?: number
}) {
  const [input, update] = useState<string>()
  return (
    <label className="field">
      {label}
      <input
        type="number"
        value={input ?? Number(value.toFixed(2))}
        onChange={(e) => update(e.target.value)}
        onBlur={() => {
          if (input && Number.isFinite(+input)) on(clamp(+input, min, max))
          update(undefined)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
      />
    </label>
  )
}
export function Slider({
  label,
  value,
  on,
  min = 0,
  max = 100,
  unit = '%',
}: {
  label: string
  value: number
  on: (v: number, base?: ProjectFile, preview?: boolean) => void
  min?: number
  max?: number
  unit?: string
}) {
  const base = useRef<ProjectFile | null>(null)
  const end = () => {
    if (base.current) {
      on(value, base.current, false)
      base.current = null
    }
  }
  return (
    <label className="slider">
      <span>{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          base.current = get().doc
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onChange={(e) => on(+e.target.value, base.current ?? undefined, !!base.current)}
      />
      <small>
        {Math.round(value)}
        {unit}
      </small>
    </label>
  )
}
function ColorField({
  color,
  on,
}: {
  color: string
  on: (v: string, b?: ProjectFile, preview?: boolean) => void
}) {
  const [txt, setTxt] = useState<string>(),
    start = useRef<ProjectFile | null>(null)
  const finish = (v: string) => {
    if (start.current) {
      on(v.toUpperCase(), start.current, false)
      start.current = null
    }
  }
  const input = useRef<HTMLInputElement>(null)
  React.useEffect(() => {
    const el = input.current
    if (!el) return
    const end = () => finish(el.value)
    el.addEventListener('change', end)
    return () => el.removeEventListener('change', end)
  })
  return (
    <div className="row colors">
      <label className="swatch" style={{ background: color }}>
        <input
          ref={input}
          type="color"
          value={color}
          onBlur={(e) => finish(e.currentTarget.value)}
          onInput={(e) => {
            start.current ??= get().doc
            on(e.currentTarget.value.toUpperCase(), start.current, true)
          }}
        />
      </label>
      <input
        aria-label="HEX"
        maxLength={7}
        value={txt ?? color}
        onChange={(e) => setTxt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
        }}
        onBlur={() => {
          if (txt && /^#?[\dA-F]{6}$/i.test(txt)) on('#' + txt.replace('#', '').toUpperCase())
          setTxt(undefined)
        }}
      />
    </div>
  )
}
function Properties({ i }: { i: Instance }) {
  const { doc: d, focus, tool, brush, detail } = useStudio(),
    [zone, zoneAt] = useState(0),
    it = lookup(d, i),
    t = i.transforms[focus],
    z = it.zones[zone] ?? it.zones[0]
  const part = d.rows.find(
    (r) =>
      r.kind === 'part' && r.view === focus && r.instanceId === i.id && (!detail || r.partId === detail),
  )
  const color = (v: string, b?: ProjectFile, preview?: boolean) =>
    change(
      (x) => {
        x.colors[z.id] = v
      },
      b,
      preview,
    )
  const trans = (
    k: keyof NonNullable<typeof t>,
    v: number | boolean,
    b?: ProjectFile,
    preview?: boolean,
  ) => {
    const orig = (b ?? d).instances.find((x) => x.id === i.id)!.transforms[focus]!
    const next = { ...orig, [k]: v }
    if (i.lockAspect && k === 'scaleX') next.scaleY = orig.scaleY * (+v / orig.scaleX)
    if (i.lockAspect && k === 'scaleY') next.scaleX = orig.scaleX * (+v / orig.scaleY)
    transformTo(focus, next, b, preview)
  }
  if (!t) return <div className="empty">В этом ракурсе нет рисунка</div>
  return (
    <div className="props">
      <div className="row subhead">
        Свойства
        <span className="grow" />
        <small>{names[focus]}</small>
      </div>
      {i.locked && (
        <button
          className="border wide"
          onClick={() =>
            change((v) => {
              v.locked = false
            })
          }
        >
          Разблокировать
        </button>
      )}
      <fieldset disabled={i.locked}>
        {z && (
          <>
            <div className="row">
              <select
                aria-label="Цветовая зона"
                value={z.id}
                onChange={(e) => zoneAt(it.zones.findIndex((a) => a.id === e.target.value))}
              >
                {it.zones.map((q) => (
                  <option key={q.id} value={q.id}>
                    {q.name}
                  </option>
                ))}
              </select>
              <ColorField color={i.colors[z.id] || z.defaultColor} on={color} />
              <button
                className="mini"
                title="Вернуть исходный цвет"
                onClick={() => color(z.defaultColor)}
              >
                <RotateCcw />
              </button>
            </div>
            <div className="palette">
              {palette(d).map((c) => (
                <Square key={c} color={c} onClick={() => color(c)} />
              ))}
            </div>
          </>
        )}
        <Slider
          label="Непрозр."
          value={i.opacity * 100}
          on={(v, b, p) =>
            change(
              (k) => {
                k.opacity = v / 100
              },
              b,
              p,
            )
          }
        />
        <details open>
          <summary>Трансформация</summary>
          <div className="row">
            <Field label="X" value={t.dx} on={(v) => trans('dx', v)} />
            <Field label="Y" value={t.dy} on={(v) => trans('dy', v)} />
            <button
              className="mini"
              title="Сбросить посадку"
              onClick={() =>
                change((x) => {
                  for (const v of directions)
                    if (x.transforms[v] && (x.linked || v === focus)) x.transforms[v] = neutral()
                })
              }
            >
              <RotateCcw />
            </button>
          </div>
          <div className="row">
            <Field
              label="Ш %"
              min={1}
              max={5000}
              value={t.scaleX * 100}
              on={(v) => trans('scaleX', v / 100)}
            />
            <Field
              label="В %"
              min={1}
              max={5000}
              value={t.scaleY * 100}
              on={(v) => trans('scaleY', v / 100)}
            />
            <button
              className={'mini ' + (i.lockAspect ? 'accent' : '')}
              title="Сохранить пропорции"
              onClick={() =>
                change((v) => {
                  v.lockAspect = !v.lockAspect
                })
              }
            >
              {i.lockAspect ? <Link2 /> : <Unlink />}
            </button>
          </div>
          <Slider
            label="Поворот"
            value={t.rotation}
            unit="°"
            min={-180}
            max={180}
            on={(v, b, p) => trans('rotation', v, b, p)}
          />
          <div className="row">
            <button
              title="По горизонтали"
              className={'border ' + (t.flipX ? 'accent' : '')}
              onClick={() => trans('flipX', !t.flipX)}
            >
              <FlipHorizontal2 />X
            </button>
            <button
              title="По вертикали"
              className={'border ' + (t.flipY ? 'accent' : '')}
              onClick={() => trans('flipY', !t.flipY)}
            >
              <FlipVertical2 />Y
            </button>
            <button
              className={'grow border ' + (i.linked ? 'accent' : '')}
              onClick={() =>
                change((x) => {
                  x.linked = !x.linked
                })
              }
            >
              {i.linked ? 'Все виды' : 'Один вид'}
            </button>
          </div>
        </details>
        <details
          onToggle={(e) => {
            if (!e.currentTarget.open) set({ tool: 'move' })
          }}
        >
          <summary>Маска перекрытия</summary>
          <div className="row">
            {(['erase', 'restore'] as const).map((v) => (
              <button
                key={v}
                className={'border grow ' + (tool === v ? 'accent' : '')}
                onClick={() => set({ tool: tool === v ? 'move' : v, framed: false })}
              >
                {v === 'erase' ? (
                  <>
                    <Eraser />
                    Скрыть
                  </>
                ) : (
                  <>
                    <Brush />
                    Вернуть
                  </>
                )}
              </button>
            ))}
            <button
              title="Очистить маску"
              className="mini"
              onClick={() =>
                edit((doc) => {
                  const r = doc.rows[d.rows.indexOf(part!)]
                  if (r?.kind === 'part') delete r.mask
                })
              }
            >
              <RotateCcw />
            </button>
          </div>
          <Slider
            label="Кисть"
            min={1}
            max={200}
            unit=" px"
            value={brush}
            on={(v) => set({ brush: v })}
          />
        </details>
        <details>
          <summary>Коррекция HSL</summary>
          {(['hue', 'saturation', 'lightness'] as const).map((field, j) => (
            <Slider
              key={field}
              label={['Оттенок', 'Насыщ.', 'Светлота'][j]}
              min={j ? 0 : -180}
              max={j ? 200 : 180}
              unit={j ? '%' : '°'}
              value={i.hsl[field]}
              on={(v, b, p) =>
                change(
                  (k) => {
                    k.hsl[field] = v
                  },
                  b,
                  p,
                )
              }
            />
          ))}
          <button
            onClick={() =>
              change((x) => {
                x.hsl = { hue: 0, saturation: 100, lightness: 100 }
              })
            }
          >
            <RotateCcw />
            Сбросить
          </button>
        </details>
      </fieldset>
    </div>
  )
}
export function Inspector({ openBase }: { openBase: (button: HTMLButtonElement) => void }) {
  const s = useStudio(),
    { doc: d, tab, selected, focus, view } = s
  const [exact, toggle] = useState(false),
    [one, filter] = useState(false),
    [drag, start] = useState<number>()
  const current = d.instances.find((i) => i.id === selected),
    photos = refs(d, tab === 'refs' && one ? selected : undefined)
  const plane =
    !exact && current && (view === 'all' || current.transforms[view])
      ? simplePlane(d.rows, selected)
      : undefined
  const seen = new Set<string>()
  const rows = d.rows
    .map((r, j) => ({ r, j }))
    .reverse()
    .filter(({ r }) => {
      if (r.kind === 'body') return true
      if (view !== 'all' && view !== r.view) return false
      if (exact) return true
      if (seen.has(r.instanceId)) return false
      seen.add(r.instanceId)
      return true
    })
  const move = (j: number) => {
    if (drag === undefined || drag === j) return
    edit((doc) => {
      if (!exact) moveGroup(doc, drag, j, view)
      else {
        const [r] = doc.rows.splice(drag, 1)
        doc.rows.splice(j, 0, r)
      }
    })
    start(undefined)
  }
  return (
    <aside className="right">
      <div className="tabs">
        <button className={tab === 'layers' ? 'selected' : ''} onClick={() => set({ tab: 'layers' })}>
          <Layers2 />
          Слои
        </button>
        <button
          className={tab === 'refs' ? 'selected' : ''}
          onClick={() => {
            if (tab !== 'refs') filter(false)
            set({ tab: 'refs' })
          }}
        >
          <ImageIcon />
          Референсы {photos.length || ''}
        </button>
      </div>
      {tab === 'refs' ? (
        <Photos items={photos} one={one} filter={filter} />
      ) : (
        <>
          <div className="layerList">
            {rows.map(({ r, j }) => {
              const body = r.kind === 'body',
                data = body ? undefined : info(d, r),
                locked = data?.i.locked ?? (r.kind === 'body' && r.locked),
                visible = exact ? r.visible : (data?.i.visible ?? r.visible)
              const key = body ? 'body' : r.instanceId
              return (
                <div
                  key={j}
                  className={
                    'layer ' +
                    (key === selected && (!exact || body || (r.view === focus && r.partId === s.detail))
                      ? 'picked '
                      : '') +
                    (!visible ? 'dim' : '')
                  }
                  draggable={!body && !locked}
                  onDragStart={() => start(j)}
                  onDragEnd={() => start(undefined)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    move(j)
                  }}
                >
                  <button
                    className="mini"
                    title={visible ? 'Скрыть' : 'Показать'}
                    onClick={() =>
                      edit((doc) => {
                        const a = doc.rows[j]
                        if (a.kind === 'body' || exact) a.visible = !a.visible
                        else {
                          const i = doc.instances.find((i) => i.id === a.instanceId)!
                          i.visible = !i.visible
                        }
                      })
                    }
                  >
                    {visible ? <Eye /> : <EyeOff />}
                  </button>
                  <button
                    className="layerName"
                    title={body ? d.base.name : data!.it.name}
                    aria-haspopup={body ? 'dialog' : undefined}
                    onClick={(e) => {
                      if (!data) openBase(e.currentTarget)
                      else
                        choose(
                          key,
                          exact && r.kind === 'part' ? r.view : view !== 'all' ? view : focus,
                          exact ? data.p.id : '',
                        )
                    }}
                  >
                    {data ? <Asset asset={data.it.thumb} alt="" /> : <PersonStanding />}
                    <span>
                      {data ? data.it.name : 'Манекен'}
                      {exact && !body && (
                        <small>
                          {names[r.view]} · {data!.p.name}
                        </small>
                      )}
                    </span>
                  </button>
                  {body && (
                    <button
                      className="mini"
                      title="Сменить манекен"
                      aria-haspopup="dialog"
                      onClick={(e) => openBase(e.currentTarget)}
                    >
                      <Settings2 />
                    </button>
                  )}
                  <button
                    className={'mini ' + (!locked ? 'quiet' : '')}
                    title={locked ? 'Разблокировать' : 'Заблокировать'}
                    onClick={() =>
                      edit((doc) => {
                        const a = doc.rows[j],
                          o = a.kind === 'body' ? a : doc.instances.find((i) => i.id === a.instanceId)!
                        o.locked = !o.locked
                      })
                    }
                  >
                    {locked ? <LockKeyhole /> : <LockKeyholeOpen />}
                  </button>
                </div>
              )
            })}
          </div>
          <div className="actions row">
            <button
              className={'mini ' + (exact ? 'accent' : '')}
              title="Показать детали и порядок"
              onClick={() => toggle(!exact)}
            >
              <Layers2 />
            </button>
            {plane ? (
              <button
                className="planeSwitch border"
                title={
                  plane === 'ahead'
                    ? 'Сразу за телом во всех ракурсах'
                    : 'Сразу перед телом во всех ракурсах'
                }
                disabled={current?.locked}
                onClick={() => edit((doc) => crossBody(doc, selected))}
              >
                {plane === 'ahead' ? 'За телом' : 'Перед телом'}
              </button>
            ) : (
              <div className="grow" />
            )}
            <button className="mini" title="Дублировать" disabled={!current} onClick={duplicate}>
              <Copy />
            </button>
            <button
              className="mini"
              title="Выше"
              disabled={!current || current.locked}
              onClick={() => edit((d) => reorder(d, selected, 1))}
            >
              <ArrowUp />
            </button>
            <button
              className="mini"
              title="Ниже"
              disabled={!current || current.locked}
              onClick={() => edit((d) => reorder(d, selected, -1))}
            >
              <ArrowDown />
            </button>
            <button
              className="mini"
              title="Удалить"
              disabled={!current || current.locked}
              onClick={() => takeOff()}
            >
              <Trash2 />
            </button>
          </div>
          {current ? (
            <Properties i={current} key={current.id} />
          ) : (
            <div className="empty">
              <Layers2 />
              Выберите вещь на холсте или в списке слоёв
            </div>
          )}
        </>
      )}
    </aside>
  )
}
