import { FrameNotice } from './FrameNotice'
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  Grid2X2,
  FlipHorizontal2,
  Blend,
  PersonStanding,
  Dices,
  Minus,
  Plus,
  Scan,
  Link2,
  Unlink,
} from 'lucide-react'
import {
  choose,
  edit,
  get,
  job,
  notify,
  randomize,
  set,
  switchView,
  transformTo,
  useStudio,
  change,
} from './store'
import {
  compose,
  info,
  lookup,
  rowKey,
  hit,
  maskPoint,
  maskEffect,
  type Stroke,
  type Piece,
} from './render'
import { directions, local, names, union, clamp, angle } from './geometry'
import { ctx, create, image, raster } from './images'
import type { Point, Rect } from './models'
const bgNames = ['Шахматный', 'Графит', 'Серый', 'Бумага']
export function Stage() {
  const s = useStudio(),
    { doc: d, view, mode, focus, pan, zoom, bg, mirror, grid, framed, tool, selected, detail } = s
  const stage = useRef<HTMLDivElement>(null),
    paper = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null)
  const [size, resize] = useState({ w: 800, h: 600 }),
    [space, hold] = useState(false),
    [cursor, mark] = useState<Point>(),
    [stroke, trace] = useState<Stroke>()
  const { width: w, height: h } = d.base.canvas
  const rect = view === 'all' ? { x: 0, y: 0, width: w, height: h } : d.base.views[view].rect
  const fit = Math.max(0.01, Math.min((size.w - 68) / rect.width, (size.h - 100) / rect.height))
  const scale = zoom * fit
  const active = d.instances.find((i) => i.id === selected),
    item = active && lookup(d, active)
  const iv = item?.views[focus],
    t = active?.transforms[focus],
    viewRect = d.base.views[focus].rect
  const box = iv && union(iv.parts.map((p) => p.rect))
  const target = d.rows.find(
    (r): r is Piece =>
      r.kind === 'part' &&
      r.instanceId === selected &&
      r.view === focus &&
      (!detail || detail === r.partId),
  )
  const moving = useRef(false),
    current = useRef(0)
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => resize({ w: e.contentRect.width, h: e.contentRect.height }))
    o.observe(stage.current!)
    const press = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (
        e.code !== 'Space' ||
        e.isComposing ||
        get().busy ||
        get().modal ||
        (el !== stage.current && el !== document.body)
      )
        return
      e.preventDefault()
      hold(true)
    }
    const release = () => hold(false)
    // За время нажатия фокус мог перейти в поле или диалог.
    const keyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') release()
    }
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', keyUp, true)
    window.addEventListener('blur', release)
    return () => {
      o.disconnect()
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', keyUp, true)
      window.removeEventListener('blur', release)
    }
  }, [])
  useEffect(() => {
    const token = ++current.current
    const call = requestAnimationFrame(() => {
      compose(d, mode, undefined, undefined, stroke)
        .then((c) => {
          const out = canvas.current
          if (!out || current.current !== token) return
          if (out.width !== w || out.height !== h) {
            out.width = w
            out.height = h
          }
          const g = ctx(out)
          g.clearRect(0, 0, w, h)
          g.drawImage(c, 0, 0)
        })
        .catch((e) => notify(e.message))
    })
    return () => {
      cancelAnimationFrame(call)
      current.current++
    }
  }, [d.base, d.instances, d.snapshots, d.rows, mode, w, h, stroke])
  const point = (e: { clientX: number; clientY: number }) => {
    const r = paper.current!.getBoundingClientRect()
    return {
      x: (mirror ? r.right - e.clientX : e.clientX - r.left) / scale + rect.x,
      y: (e.clientY - r.top) / scale + rect.y,
    }
  }
  function magnify(ratio: number, x = 0, y = 0) {
    const next = clamp(scale * ratio, Math.min(0.1, fit), 4) / fit
    set({ zoom: next, pan: { x: x - ((x - pan.x) * next) / zoom, y: y - ((y - pan.y) * next) / zoom } })
  }
  useEffect(() => {
    const el = stage.current!
    function wheel(e: WheelEvent) {
      e.preventDefault()
      const p = el.getBoundingClientRect()
      magnify(
        Math.exp(-e.deltaY * 0.0018),
        e.clientX - p.left - p.width / 2,
        e.clientY - p.top - p.height / 2,
      )
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })
  function start(e: React.PointerEvent) {
    if (e.button === 2 || moving.current || s.busy || !paper.current) return
    e.preventDefault()
    stage.current?.focus({ preventScroll: true })
    const origin = point(e),
      move = space || e.button === 1,
      handle = (e.target as HTMLElement).dataset.handle
    const v = directions.find((v) => {
      const r = d.base.views[v].rect
      return origin.x >= r.x && origin.x < r.x + r.width
    })
    if (!move && (!v || (view !== 'all' && v !== view) || origin.y < 0 || origin.y >= h)) {
      choose('')
      return
    }
    let ended = false,
      aborted = false,
      last: PointerEvent | undefined,
      perform: ((q: PointerEvent, finish: boolean) => void) | undefined
    moving.current = true
    // Hit testing and strokes can resolve after switching projects or looks.
    let gestureDoc = d
    const currentScene = () => get().currentSession === s.currentSession && get().doc === gestureDoc
    function drag(q: PointerEvent) {
      if (!currentScene()) return cancel()
      last = q
      perform?.(q, false)
    }
    function finish(q: PointerEvent) {
      if (!currentScene()) return cancel()
      clear()
      ended = true
      last = q
      perform?.(q, true)
    }
    function cancel() {
      aborted = true
      clear()
      if (currentScene()) set({ doc: d })
      trace(undefined)
    }
    function key(q: KeyboardEvent) {
      if (q.key === 'Escape') {
        q.stopImmediatePropagation()
        cancel()
      }
    }
    function clear() {
      moving.current = false
      window.removeEventListener('pointermove', drag)
      window.removeEventListener('pointerup', finish)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', key, true)
    }
    function bind(fn: typeof perform) {
      perform = fn
      if (last && !aborted) fn?.(last, ended)
    }
    window.addEventListener('pointermove', drag)
    window.addEventListener('pointerup', finish)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', key, true)
    if (move) {
      bind((q) => set({ pan: { x: pan.x + q.clientX - e.clientX, y: pan.y + q.clientY - e.clientY } }))
      return
    }
    async function prepare() {
      if (tool !== 'move') {
        const part = d.rows.find(
          (r): r is Piece =>
            r.kind === 'part' &&
            r.view === v &&
            r.instanceId === selected &&
            (focus !== v || !detail || detail === r.partId),
        )
        if (!part?.visible || !active?.visible || active.locked || !active.opacity) {
          notify('Выберите видимую разблокированную деталь')
          return
        }
        if (tool === 'restore' && !part.mask) return
        const { p } = info(d, part),
          c = create(p.rect.width, p.rect.height),
          g = ctx(c)
        if (part.mask) g.drawImage(await image(part.mask), 0, 0)
        if (aborted || !currentScene()) return
        set({ focus: v!, detail: p.id })
        let prev = maskPoint(d, part, origin)
        g.lineCap = 'round'
        g.lineWidth = s.brush
        g.strokeStyle = 'white'
        g.globalCompositeOperation = tool === 'erase' ? 'source-over' : 'destination-out'
        let dirty: Rect | undefined
        const pad = Math.ceil(s.brush / 2) + 1
        function paint(pt: Point) {
          const dab = {
            x: Math.floor(pt.x) - pad,
            y: Math.floor(pt.y) - pad,
            width: 2 * pad + 1,
            height: 2 * pad + 1,
          }
          dirty = dirty ? union([dirty, dab]) : dab
          g.beginPath()
          g.moveTo(prev.x, prev.y)
          g.lineTo(pt.x + 0.001, pt.y + 0.001)
          g.stroke()
          prev = pt
          trace({ row: part!, canvas: c })
        }
        paint(prev)
        bind((q, done) => {
          paint(maskPoint(d, part, point(q)))
          if (done)
            void job('Сохраняю маску', async () => {
              if (!dirty) return
              const effect = await maskEffect(d, part, c, dirty)
              if (effect === 'skip' || !currentScene()) return
              const mask = effect === 'write' ? await raster(c) : undefined
              if (!currentScene()) return
              edit((a) => {
                const r = a.rows.find((r) => r.kind === 'part' && rowKey(r) === rowKey(part))
                if (r?.kind !== 'part') return
                if (mask) r.mask = mask
                else delete r.mask
              })
            }).finally(() => trace(undefined))
        })
        return
      }
      const part = handle ? target : await hit(d, origin, v!)
      if (aborted || !currentScene()) return
      if (!part) {
        choose('')
        return
      }
      const { i, iv, t } = info(d, part),
        r = d.base.views[part.view].rect
      if (i.locked) return
      choose(i.id, part.view, part.partId)
      const pivot = { x: iv.pivot.x + r.x, y: iv.pivot.y + r.y }
      const source = local(origin, pivot, t, true)
      const ang = (p: Point) => Math.atan2(p.y - pivot.y - t.dy, p.x - pivot.x - t.dx)
      bind((q, done) => {
        const dest = point(q),
          next = { ...t },
          dx = dest.x - origin.x,
          dy = dest.y - origin.y
        if (!handle) {
          next.dx += Math.round(dx)
          next.dy += Math.round(dy)
        } else if (handle === 'rotate')
          next.rotation = angle(t.rotation + ((ang(dest) - ang(origin)) * 180) / Math.PI)
        else {
          const end = local(dest, pivot, t, true)
          const rx = (end.x - pivot.x) / (source.x - pivot.x || 1),
            ry = (end.y - pivot.y) / (source.y - pivot.y || 1)
          let fx = handle.includes('x') ? rx : 1,
            fy = handle.includes('y') ? ry : 1
          if (i.lockAspect || q.shiftKey) fx = fy = Math.abs(fx - 1) > Math.abs(fy - 1) ? fx : fy
          next.scaleX = clamp(t.scaleX * fx, 0.01, 50)
          next.scaleY = clamp(t.scaleY * fy, 0.01, 50)
        }
        if (!handle && Math.round(dx) === 0 && Math.round(dy) === 0) {
          if (done) set({ doc: d })
          return
        }
        transformTo(part.view, next, d, !done)
        gestureDoc = get().doc
      })
    }
    void prepare().catch((err) => {
      cancel()
      notify(err.message)
    })
  }
  const handles =
    box &&
    t &&
    iv &&
    framed &&
    active &&
    !active.locked &&
    tool === 'move' &&
    active.visible &&
    (view === 'all' || focus === view)
  const renderPoint = (x: number, y: number) => {
    const p = local({ x: box!.x + box!.width * x, y: box!.y + box!.height * y }, iv!.pivot, t!)
    return { x: (p.x + viewRect.x - rect.x) * scale, y: (p.y + viewRect.y - rect.y) * scale }
  }
  const points = handles
    ? [
        [0, 0],
        [0.5, 0],
        [1, 0],
        [1, 0.5],
        [1, 1],
        [0.5, 1],
        [0, 1],
        [0, 0.5],
      ].map(([x, y]) => renderPoint(x, y))
    : []
  const control = points[1],
    rot = control && {
      x: control.x + Math.sin((t!.rotation * Math.PI) / 180) * 24,
      y: control.y - Math.cos((t!.rotation * Math.PI) / 180) * 24,
    }
  return (
    <main
      className="middle"
      onClick={(e) => {
        // Pointer use of the toolbar returns to canvas pan/Tab. Keyboard
        // users keep their native button focus and can keep tabbing.
        if (e.detail && (e.target as Element).closest('button'))
          stage.current?.focus({ preventScroll: true })
      }}
    >
      <div className="viewbar">
        <div className="seg">
          {(['all', ...directions] as const).map((v) => (
            <button key={v} onClick={() => switchView(v)} className={view === v ? 'on' : ''}>
              {v === 'all' ? 'Все виды' : names[v]}
            </button>
          ))}
        </div>
        <button
          className={'view-link ' + (active?.linked ? 'accent' : 'border')}
          disabled={!active}
          aria-pressed={active?.linked}
          title={
            !active
              ? 'Выберите вещь'
              : active.linked
                ? 'Связано · менять все виды'
                : 'Менять только этот вид'
          }
          onClick={() =>
            change((i) => {
              i.linked = !i.linked
            })
          }
        >
          {active?.linked ? <Link2 /> : <Unlink />}
          {!active ? 'Выберите вещь' : active.linked ? 'Все ракурсы вещи' : 'Только этот ракурс'}
        </button>
      </div>
      <div
        className={'stage ' + (space ? 'hand ' : tool !== 'move' ? 'drawing' : '')}
        ref={stage}
        tabIndex={-1}
        onPointerDown={start}
        onPointerMove={(e) => {
          if (tool !== 'move') {
            const p = stage.current!.getBoundingClientRect()
            mark({ x: e.clientX - p.left, y: e.clientY - p.top })
          }
        }}
        onPointerLeave={() => mark(undefined)}
      >
        <div
          className="sheet-holder"
          style={{
            width: rect.width * scale,
            height: rect.height * scale,
            transform: 'translate(-50%,-50%) translate(' + pan.x + 'px,' + pan.y + 'px)',
          }}
        >
          <div className="sheet-title">
            <span>{d.base.name}</span>
            <span>
              {rect.width} × {rect.height} px
            </span>
          </div>
          <div ref={paper} className={'paper bg' + bg} style={{ transform: mirror ? 'scaleX(-1)' : '' }}>
            <canvas
              ref={canvas}
              style={{
                width: w * scale,
                height: h * scale,
                left: -rect.x * scale,
                top: -rect.y * scale,
              }}
            />
            {grid && (
              <svg className="grid" viewBox={[rect.x, 0, rect.width, h].join(' ')}>
                {directions.map((v) => {
                  const { rect: r, anchors: a } = d.base.views[v]
                  return (
                    <g key={v}>
                      <path d={'M' + r.x + ' 0v' + h + ' M' + (r.x + a.waist.x) + ' 0v' + h} />
                      {Object.values(a).map((pt, j) => (
                        <path key={j} d={'M' + r.x + ' ' + pt.y + 'h' + r.width} />
                      ))}
                    </g>
                  )
                })}
              </svg>
            )}
            {handles && (
              <svg className="handles">
                <polygon points={points.map((p) => p.x + ',' + p.y).join(' ')} />
                <path d={'M' + control.x + ' ' + control.y + 'L' + rot.x + ' ' + rot.y} />
                <circle data-handle="rotate" cx={rot.x} cy={rot.y} r={5} style={{ cursor: 'grab' }} />
                {points.map((p, j) => (
                  <rect
                    key={j}
                    data-handle={j % 2 === 0 ? 'xy' : j % 4 === 1 ? 'y' : 'x'}
                    x={p.x - 4}
                    y={p.y - 4}
                    width="8"
                    height="8"
                    style={{ cursor: ['nwse-resize', 'ns-resize', 'nesw-resize', 'ew-resize'][j % 4] }}
                  />
                ))}
              </svg>
            )}
          </div>
          {view === 'all' && (
            <div className="rulers">
              {directions.map((v) => (
                <label key={v} style={{ width: d.base.views[v].rect.width * scale }}>
                  {names[v]}
                </label>
              ))}
            </div>
          )}
        </div>
        {active?.visible && active.opacity > 0 && <FrameNotice doc={d} active={active} view={view} />}
        {cursor && tool !== 'move' && (
          <i
            className="cursor"
            style={{
              left: cursor.x,
              top: cursor.y,
              width: scale * s.brush * (t?.scaleX ?? 1),
              height: scale * s.brush * (t?.scaleY ?? 1),
            }}
          />
        )}
      </div>
      <div className="tools">
        <div className="dock">
          <button
            className={mode === 'silhouette' ? 'on' : ''}
            onClick={() => set({ mode: mode === 'silhouette' ? 'color' : 'silhouette' })}
            title="Силуэт (S)"
          >
            <PersonStanding />
            <span>Силуэт</span>
          </button>
          <button
            className={mode === 'tone' ? 'on' : ''}
            onClick={() => set({ mode: mode === 'tone' ? 'color' : 'tone' })}
            title="ЧБ / Тон (V)"
          >
            <Blend />
            <span>Тон</span>
          </button>
          <button
            className={mirror ? 'on' : ''}
            onClick={() => set({ mirror: !mirror })}
            title="Отразить вид (H)"
          >
            <FlipHorizontal2 />
          </button>
          <button className={grid ? 'on' : ''} onClick={() => set({ grid: !grid })} title="Направляющие">
            <Grid2X2 />
          </button>
          <button onClick={() => set({ bg: (bg + 1) % 4 })} title={'Фон: ' + bgNames[bg]}>
            <i className={'sample bg' + bg} />
          </button>
          <b />
          <button onClick={randomize} title="Случайный комплект">
            <Dices />
            <span>Случайный</span>
          </button>
        </div>
        <div className="dock zoom">
          <button title="Уменьшить" onClick={() => magnify(1 / 1.2)}>
            <Minus />
          </button>
          <button title="Натуральный размер" onClick={() => set({ zoom: 1 / fit, pan: { x: 0, y: 0 } })}>
            {Math.round(scale * 100)}%
          </button>
          <button title="Увеличить" onClick={() => magnify(1.2)}>
            <Plus />
          </button>
          <b />
          <button title="Вписать в окно" onClick={() => set({ zoom: 1, pan: { x: 0, y: 0 } })}>
            <Scan />
          </button>
        </div>
      </div>
    </main>
  )
}
