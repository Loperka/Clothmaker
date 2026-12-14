import { Asset } from './Asset'
import React, { useEffect, useRef, useState } from 'react'
import { ArrowRight, Plus, Trash2, Check, Save, Upload, RefreshCcw, ArrowDownToLine } from 'lucide-react'
import { pick, openPicker } from './App'
import { Preview } from './Dialogs'
import { HandContour } from './HandContour'
import type { ProjectCopy } from './store'
import { install, job, notify, saveArchive, set, useBase, useStudio } from './store'
import {
  create,
  content,
  ctx,
  raster,
  copy,
  fit,
  readPicture,
  image,
  id,
  fingerprint,
  type Canvas,
} from './images'
import { directions, anchors, slots, names, layout, union, inferViews, validCuts } from './geometry'
import { fresh, add, compatible } from './scene'
import { thumbnail } from './render'
import type { Item, Part, View, Slot, Photo, LibraryFile, BaseFile, ProjectFile } from './models'
import { template } from './export'
type Material = {
  key: string
  title: string
  line?: Canvas
  areas: { key: string; canvas: Canvas; name: string; color: string }[]
  plane: Record<View, Part['plane']>
  order: number
  only: View | 'sheet'
}
function blank(): Material {
  return {
    key: id(),
    title: 'Основная деталь',
    areas: [],
    plane: { left: 'ahead', right: 'ahead', front: 'ahead', back: 'ahead' },
    order: 50,
    only: 'sheet',
  }
}
const pickPng = (fn: (c: Canvas, f: File) => void) =>
  pick('image/png', (f) => job('Читаю PNG', async () => fn(await readPicture(f), f)))
const namesOf = (n: string) => n.replace(/\.[^.]+$/, '').slice(0, 90)
const requireText = (s: string) => {
  if (!s.trim()) throw Error('Заполните название')
  return s.trim()
}
export function Creator() {
  const { doc: d, packs } = useStudio()
  const [page, go] = useState(0),
    [layers, update] = useState<Material[]>([blank()]),
    [title, name] = useState(''),
    [slot, place] = useState<Slot>('torso'),
    [tags, tag] = useState(''),
    [photos, ref] = useState<Photo[]>([])
  const [sample, preview] = useState<{ a: LibraryFile; d: ProjectFile }>(),
    [selected, select] = useState<string[]>([]),
    [label, rename] = useState(''),
    [version, rev] = useState('1.0.0'),
    [author, sign] = useState(''),
    [link, site] = useState(''),
    [rights, license] = useState(''),
    [auto, toggle] = useState(true),
    [cover, art] = useState<Canvas>()
  const drafts = packs
    .filter((p) => p.author.name === 'Локальный черновик' && compatible(p, d.base))
    .flatMap((p) => p.items)
  const [pivots, points] = useState<Record<View, { x: number; y: number }> | undefined>()
  const resetPreview = () => preview(undefined)
  function patch(i: number, m: Partial<Material>) {
    update(layers.map((x, j) => (i === j ? { ...x, ...m } : x)))
    resetPreview()
  }
  function packOptions() {
    return {
      baseId: d.base.baseId,
      layoutHash: d.base.layoutHash,
      packId: id(),
      kind: 'library' as const,
      formatVersion: '2.0' as const,
    }
  }
  async function build() {
    const item: Item = {
      id: id(),
      name: requireText(title),
      slot,
      tags: tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      zones: [],
      photos,
      thumb: d.base.line,
      views: {},
    }
    const notices = new Set<string>()

    for (const layer of layers) {
      if (!layer.line) throw Error('Добавьте PNG каждой детали')
      const dims = layer.only === 'sheet' ? d.base.canvas : d.base.views[layer.only].rect
      if (
        [layer.line, ...layer.areas.map((a) => a.canvas)].some(
          (c) => c.width !== dims.width || c.height !== dims.height,
        )
      )
        throw Error('Размер всех PNG детали должен быть ' + dims.width + ' × ' + dims.height)
      const areaIds = layer.areas.map((a) => {
        const same = item.zones.find((z) => z.name === a.name)
        if (same) {
          if (same.defaultColor !== a.color.toUpperCase())
            throw Error(
              'Для зоны «' +
                same.name +
                '» указаны разные цвета. Переименуйте её или выберите один цвет.',
            )
          return same.id
        }
        item.zones.push({ id: a.key, name: requireText(a.name), defaultColor: a.color.toUpperCase() })
        return a.key
      })
      for (const v of directions) {
        if (layer.only !== 'sheet' && layer.only !== v) continue
        const base = d.base.views[v],
          r = { ...base.rect, x: layer.only === 'sheet' ? base.rect.x : 0 }
        const sources = [layer.line, ...layer.areas.map((a) => a.canvas)]
        const boxes = sources.map((c) => content(c, r)).filter((q) => !!q)
        if (!boxes.length) continue
        const box = union(boxes)
        if (!box.x || box.x + box.width === r.width) notices.add('Рисунок касается границы: ' + names[v])
        const [line, ...masks] = await Promise.all(
          sources.map((c) => raster(copy(c, { ...box, x: box.x + r.x }))),
        )
        const part: Part = {
          id: id(),
          name: requireText(layer.title),
          rect: box,
          order: layer.order,
          plane: layer.plane[v],
          art: !masks.length
            ? { mode: 'flat', image: line }
            : { mode: 'ink', line, fills: masks.map((mask, i) => ({ zoneId: areaIds[i], mask })) },
        }
        const iv = (item.views[v] ??= { pivot: pivots?.[v] ?? base.anchors[anchors[slot]], parts: [] })
        iv.parts.push(part)
      }
    }
    if (!Object.keys(item.views).length) throw Error('Все изображения пустые')
    for (const v of directions) if (!item.views[v]) notices.add('Нет ракурса: ' + names[v])
    if (notices.size && !confirm([...notices, 'Продолжить примерку?'].join('\n'))) return
    item.thumb = await thumbnail(item)
    const a: LibraryFile = {
      ...packOptions(),
      name: 'Черновик • ' + item.name,
      items: [item],
      preview: item.thumb,
      author: { name: 'Локальный черновик' },
      version: '1.0.0',
    }
    const doc = fresh(d.base)
    add(doc, a, item)
    preview({ a, d: doc })
  }
  async function assemble() {
    const items = drafts.filter((it) => selected.includes(it.id))
    if (!items.length) throw Error('Выберите вещи из черновиков')
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Введите версию в формате 1.0.0')
    const pic = create(600, 600)
    ctx(pic).fillStyle = '#292937'
    ctx(pic).fillRect(0, 0, 600, 600)
    if (cover) fit(pic, cover, 0, 0, 600, 600)
    else
      for (const [j, it] of items.slice(0, 4).entries()) {
        const size = items.length === 1 ? 600 : 300
        fit(pic, await image(it.thumb), (j % 2) * size, Math.floor(j / 2) * size, size, size)
      }
    const a: LibraryFile = {
      ...packOptions(),
      name: requireText(label),
      version,
      author: { name: author.trim() || 'Автор', url: link },
      license: rights,
      items,
      preview: await raster(pic, true),
    }
    if (await saveArchive(a)) {
      if (auto) await install(a)
      set({ modal: '' })
      notify('Библиотека сохранена')
    }
  }
  return (
    <div className="stack">
      <div className="seg">
        <button className={!page ? 'on' : ''} onClick={() => go(0)}>
          Добавить вещь
        </button>
        <button className={page ? 'on' : ''} onClick={() => go(1)}>
          Собрать .CltMLib ({drafts.length})
        </button>
      </div>
      {page ? (
        <>
          <div className="row">
            <input
              placeholder="Название библиотеки"
              maxLength={90}
              value={label}
              onChange={(e) => rename(e.target.value)}
            />
            <input
              aria-label="Версия"
              style={{ width: 110 }}
              value={version}
              onChange={(e) => rev(e.target.value)}
            />
          </div>
          <div className="row">
            <input
              placeholder="Автор"
              maxLength={100}
              value={author}
              onChange={(e) => sign(e.target.value)}
            />
            <input
              placeholder="Ссылка на портфолио"
              value={link}
              onChange={(e) => site(e.target.value)}
            />
          </div>
          <input
            placeholder="Лицензия и условия использования"
            value={rights}
            onChange={(e) => license(e.target.value)}
          />
          <button className="border" onClick={() => pickPng((c) => art(c))}>
            {cover ? 'Обложка добавлена · заменить' : 'Загрузить обложку PNG или оставить автоколлаж'}
          </button>
          {!drafts.length && (
            <p>Для этой базы ещё нет черновиков. Создайте первую вещь на соседней вкладке.</p>
          )}
          {drafts.map((it) => (
            <label key={it.id} className="row pack">
              <input
                type="checkbox"
                checked={selected.includes(it.id)}
                onChange={(e) =>
                  select(e.target.checked ? [...selected, it.id] : selected.filter((k) => k !== it.id))
                }
              />
              <Asset asset={it.thumb} />
              {it.name}
            </label>
          ))}
          <label className="row">
            <input type="checkbox" checked={auto} onChange={() => toggle(!auto)} />
            Установить после сборки
          </label>
          <p>Перед публикацией проверьте права на фотографии и иллюстрации.</p>
          <button
            className="primary"
            disabled={!selected.length}
            onClick={() => job('Собираю пакет', assemble)}
          >
            <Save />
            Сохранить библиотеку
          </button>
        </>
      ) : sample ? (
        <>
          <Preview doc={sample.d} />
          <p>
            Проверьте посадку, особенно край рукавов и обувь. Рисунок сохранится вместе с масками и
            фотографиями.
          </p>
          <div className="row">
            <button onClick={resetPreview}>Назад</button>
            <button
              className="primary grow"
              onClick={() =>
                job('Сохраняю', async () => {
                  await install(sample.a)
                  select([...selected, sample.a.items[0].id])
                  update([blank()])
                  name('')
                  tag('')
                  ref([])
                  points(undefined)
                  resetPreview()
                  go(1)
                })
              }
            >
              <Check />
              Сохранить в черновики
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="row">
            <p className="grow">
              {d.base.name} · {d.base.canvas.width} × {d.base.canvas.height} px
            </p>
            <button className="border" onClick={() => job('Сохраняю шаблон', () => template(d))}>
              <ArrowDownToLine />
              Шаблон PNG
            </button>
          </div>
          <div className="row">
            <input
              value={title}
              onChange={(e) => name(e.target.value)}
              maxLength={80}
              placeholder="Название вещи"
            />
            <select
              value={slot}
              onChange={(e) => {
                place(e.target.value as Slot)
                points(undefined)
              }}
            >
              {Object.entries(slots).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <input value={tags} onChange={(e) => tag(e.target.value)} placeholder="Теги через запятую" />
          {layers.map((l, j) => (
            <section className="part stack" key={l.key}>
              <div className="row">
                <input value={l.title} onChange={(e) => patch(j, { title: e.target.value })} />
                <select
                  value={l.only}
                  onChange={(e) => patch(j, { only: e.target.value as View | 'sheet' })}
                >
                  <option value="sheet">Весь лист</option>
                  {directions.map((v) => (
                    <option key={v} value={v}>
                      {names[v]}
                    </option>
                  ))}
                </select>
                {j > 0 && (
                  <button className="icon" onClick={() => update(layers.filter((x) => x !== l))}>
                    <Trash2 />
                  </button>
                )}
              </div>
              <button
                className="border"
                onClick={() =>
                  pickPng((c, f) => {
                    patch(j, { line: c })
                    if (!title) name(namesOf(f.name))
                  })
                }
              >
                <Upload />
                {l.line
                  ? 'Рисунок ' + l.line.width + ' × ' + l.line.height + ' · заменить'
                  : 'Контур или плоский рисунок PNG'}
              </button>
              {l.areas.map((a, n) => (
                <div className="row" key={a.key}>
                  <input
                    value={a.name}
                    onChange={(e) =>
                      patch(j, {
                        areas: l.areas.map((q) => (q === a ? { ...q, name: e.target.value } : q)),
                      })
                    }
                  />
                  <input
                    type="color"
                    value={a.color}
                    onChange={(e) =>
                      patch(j, {
                        areas: l.areas.map((q) => (q === a ? { ...q, color: e.target.value } : q)),
                      })
                    }
                  />
                  <button
                    className="icon"
                    onClick={() => patch(j, { areas: l.areas.filter((q) => q !== a) })}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  pickPng((c) =>
                    patch(j, {
                      areas: [
                        ...l.areas,
                        { canvas: c, key: id(), name: 'Зона ' + (l.areas.length + 1), color: '#eb815d' },
                      ],
                    }),
                  )
                }
              >
                <Plus />
                Зона цвета · альфа-маска PNG
              </button>
              <details>
                <summary>Порядок и перекрытия</summary>
                <label className="row">
                  Порядок
                  <input
                    type="number"
                    value={l.order}
                    onChange={(e) => patch(j, { order: +e.target.value })}
                  />
                </label>
                {directions.map((v) => (
                  <label className="row" key={v}>
                    {names[v]}
                    <select
                      value={l.plane[v]}
                      onChange={(e) => patch(j, { plane: { ...l.plane, [v]: e.target.value } })}
                    >
                      <option value="ahead">Перед телом</option>
                      <option value="behind">За телом</option>
                    </select>
                  </label>
                ))}
              </details>
            </section>
          ))}
          <button
            className="border"
            onClick={() => update([...layers, { ...blank(), title: 'Деталь ' + (layers.length + 1) }])}
          >
            <Plus />
            Добавить деталь
          </button>
          <details>
            <summary>Опорные точки предмета</summary>
            {directions.map((v) => (
              <div key={v} className="row">
                <span className="grow">{names[v]}</span>
                {(['x', 'y'] as const).map((k) => (
                  <label className="row" key={k}>
                    {k}
                    <input
                      type="number"
                      value={pivots?.[v][k] ?? d.base.views[v].anchors[anchors[slot]][k]}
                      onChange={(e) => {
                        const pts = structuredClone(
                          pivots ??
                            (Object.fromEntries(
                              directions.map((v) => [v, d.base.views[v].anchors[anchors[slot]]]),
                            ) as Record<View, { x: number; y: number }>),
                        )
                        pts[v][k] = +e.target.value
                        points(pts)
                      }}
                    />
                  </label>
                ))}
              </div>
            ))}
          </details>
          {photos.map((p) => (
            <div className="part stack" key={p.id}>
              <div className="row pack">
                <Asset asset={p.image} />
                <span className="grow">Фото</span>
                <button className="icon" onClick={() => ref(photos.filter((f) => f.id !== p.id))}>
                  <Trash2 />
                </button>
              </div>
              <div className="photo-fields">
                {(['caption', 'material', 'source', 'rights'] as const).map((k, j) => (
                  <input
                    key={k}
                    placeholder={['Подпись', 'Материал', 'Источник', 'Права'][j]}
                    value={p[k] || ''}
                    maxLength={220}
                    onChange={(e) =>
                      ref(photos.map((q) => (q === p ? { ...p, [k]: e.target.value } : q)))
                    }
                  />
                ))}
              </div>
            </div>
          ))}
          {photos.length < 4 && (
            <button
              onClick={() =>
                pick('image/png,image/jpeg,image/webp', (f) =>
                  job('Сжимаю фото', async () =>
                    ref([
                      ...photos,
                      {
                        id: id(),
                        image: await raster(await readPicture(f, 1200), true),
                        caption: '',
                        material: '',
                      },
                    ]),
                  ),
                )
              }
            >
              <Plus />
              Добавить фото ({photos.length}/4)
            </button>
          )}
          <button className="primary" onClick={() => job('Обрезаю и примеряю', build)}>
            Проверить посадку
            <ArrowRight />
          </button>
        </>
      )}
    </div>
  )
}
function isolate(c: Canvas, tolerance: number, clear: boolean) {
  const { width: w, height: h } = c
  const img = ctx(c).getImageData(0, 0, w, h),
    a = img.data
  const mask = create(w, h),
    line = create(w, h),
    coverage = ctx(mask).createImageData(w, h)
  const visited = new Uint8Array(w * h),
    queue = new Int32Array(w * h)
  let len = 0
  function enqueue(i: number) {
    if (visited[i]) return
    visited[i] = 1
    const k = i * 4
    if (a[k + 3] < 28 || Math.min(a[k], a[k + 1], a[k + 2]) >= 255 - tolerance) {
      queue[len++] = i
      visited[i] = 2
    }
  }
  if (clear) {
    for (let x = 0; x < w; x++) {
      enqueue(x)
      enqueue(x + w * (h - 1))
    }
    for (let y = 0; y < h; y++) {
      enqueue(y * w)
      enqueue(y * w + w - 1)
    }
    for (let j = 0; j < len; j++) {
      const i = queue[j]
      if (i % w > 0) enqueue(i - 1)
      if (i % w < w - 1) enqueue(i + 1)
      if (i >= w) enqueue(i - w)
      if (i < w * (h - 1)) enqueue(i + w)
    }
  }
  for (let i = 0; i < w * h; i++) {
    const k = 4 * i
    coverage.data[k + 3] = clear ? (visited[i] === 2 ? 0 : 255) : a[k + 3]
    if (!clear) continue
    if (visited[i] === 2 || a[k + 3] === 0) {
      a[k + 3] = 0
      continue
    }
    if (Math.max(a[k], a[k + 1], a[k + 2]) - Math.min(a[k], a[k + 1], a[k + 2]) < 12) {
      a[k + 3] = (Math.min(255, (255 - a[k]) * 1.14) * a[k + 3]) / 255
      a[k] = a[k + 1] = a[k + 2] = 20
    }
  }
  ctx(mask).putImageData(coverage, 0, 0)
  ctx(line).putImageData(img, 0, 0)
  return { line, mask }
}
export function BaseEditor({ onCopy }: { onCopy: (pending: ProjectCopy) => void }) {
  const { doc, base } = useStudio()
  const [src, source] = useState<Canvas>(),
    [name, label] = useState('Новая база'),
    [tol, tolerance] = useState(24),
    [white, clear] = useState(true),
    [views, adjust] = useState(doc.base.views)
  const [brush, tool] = useState<'cut' | 'restore' | 'off'>('off'),
    [size, width] = useState(23),
    [assets, layers] = useState<{ line: Canvas; mask: Canvas }>()
  const [paint, setPaint] = useState('#F7F1E9')
  const ref = useRef<HTMLCanvasElement>(null)
  function redraw() {
    if (!assets || !src || !ref.current) return
    const g = ctx(ref.current)
    g.clearRect(0, 0, src.width, src.height)
    g.drawImage(assets.mask, 0, 0)
    g.globalCompositeOperation = 'source-in'
    g.fillStyle = paint
    g.fillRect(0, 0, src.width, src.height)
    g.globalCompositeOperation = 'source-over'
    g.drawImage(assets.line, 0, 0)
    g.strokeStyle = '#8152ec'
    g.lineWidth = Math.max(1, src.width / 950)
    for (const v of directions) {
      const vr = views[v]
      g.beginPath()
      g.moveTo(vr.rect.x, 0)
      g.lineTo(vr.rect.x, src.height)
      g.stroke()
      for (const a of Object.values(vr.anchors)) {
        g.fillStyle = '#774fe5'
        g.beginPath()
        g.arc(vr.rect.x + a.x, a.y, src.width / 290, 0, 2 * Math.PI)
        g.fill()
      }
    }
  }
  useEffect(redraw, [views, assets, src, paint])
  function paintMask(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!assets || brush === 'off') return
    const el = e.currentTarget,
      box = el.getBoundingClientRect(),
      g = ctx(assets.mask)
    function pos(e: { clientX: number; clientY: number }) {
      return [
        ((e.clientX - box.left) * el.width) / box.width,
        ((e.clientY - box.top) * el.height) / box.height,
      ]
    }
    let [x, y] = pos(e)
    g.globalCompositeOperation = brush === 'cut' ? 'destination-out' : 'source-over'
    g.strokeStyle = '#fff'
    g.lineCap = 'round'
    g.lineWidth = size
    function stroke(q: { clientX: number; clientY: number }) {
      const [u, v] = pos(q)
      g.beginPath()
      g.moveTo(x, y)
      g.lineTo(u + 0.001, v)
      g.stroke()
      x = u
      y = v
      redraw()
    }
    stroke(e)
    el.setPointerCapture(e.pointerId)
    el.onpointermove = stroke
    el.onlostpointercapture = () => {
      el.onpointermove = null
    }
  }
  async function apply() {
    if (!src || !assets || !valid) return
    if (!content(assets.mask))
      throw Error('Маска тела пуста. Проверьте допуск и кистью восстановите силуэт.')
    if (
      cuts.some((x) => content(assets.mask, { x, y: 0, width: 1, height: src.height })) &&
      !confirm('Разделитель пересекает непрозрачный участок. Использовать эту разметку?')
    )
      return
    const b: BaseFile = {
      kind: 'base',
      formatVersion: '2.0',
      name: requireText(name),
      version: '1.0.0',
      baseId: id(),
      layoutHash: '',
      canvas: { width: src.width, height: src.height },
      bodyColor: paint,
      line: await raster(assets.line),
      bodyMask: await raster(assets.mask),
      views,
    }
    b.layoutHash = await fingerprint(b)
    await useBase(b)
  }
  const [draft, setDraft] = useState<string[]>()
  const cuts = directions.slice(1).map((v) => views[v].rect.x)
  const fields = draft ?? cuts.map(String)
  const valid = validCuts(fields.map(Number), src?.width ?? 0)
  return (
    <div className="stack">
      {src && assets ? (
        <>
          <input value={name} onChange={(e) => label(e.target.value)} />
          <canvas
            className="basepic bg0"
            ref={ref}
            width={src.width}
            height={src.height}
            onPointerDown={paintMask}
          />
          <div className="row">
            <label className="row">
              <input type="checkbox" checked={white} onChange={() => clear(!white)} />
              Убрать белый фон
            </label>
            <span>Допуск</span>
            <input
              style={{ width: 110 }}
              type="range"
              min={0}
              max={90}
              value={tol}
              onChange={(e) => tolerance(+e.target.value)}
            />
            <button className="border" onClick={() => layers(isolate(src, tol, white))}>
              <RefreshCcw />
              Пересчитать маску
            </button>
          </div>
          <div className="row">
            Маска
            <button className={brush === 'cut' ? 'accent' : 'border'} onClick={() => tool('cut')}>
              Стереть
            </button>
            <button
              className={brush === 'restore' ? 'accent' : 'border'}
              onClick={() => tool('restore')}
            >
              Вернуть
            </button>
            <input
              type="range"
              min={1}
              max={150}
              value={size}
              onChange={(e) => width(+e.target.value)}
            />
            <input
              aria-label="Цвет тела"
              type="color"
              value={paint}
              onChange={(e) => setPaint(e.target.value)}
            />
          </div>
          <div className="row">
            <span>Разделители X</span>
            {fields.map((x, j) => (
              <input
                type="number"
                key={j}
                aria-label={'Разделитель ' + (j + 1)}
                aria-invalid={!valid}
                step={1}
                value={x}
                onChange={(e) => setDraft(fields.with(j, e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                }}
                onBlur={() => {
                  if (!draft || !valid) return
                  if (draft.some((n, i) => Number(n) !== cuts[i]))
                    adjust(layout(src.width, src.height, draft.map(Number)))
                  setDraft(undefined)
                }}
              />
            ))}
          </div>
          {!valid && <p role="alert">Укажите три целых числа по возрастанию от 1 до {src.width - 1}.</p>}
          <p>
            Слева направо — два профиля, анфас и спина. Сначала поставьте разделители. Их перемещение
            сбрасывает опорные точки.
          </p>
          <details>
            <summary>Опорные точки в пределах ракурса</summary>
            {directions.map((v) => (
              <div key={v}>
                <h3>{names[v]}</h3>
                {Object.entries(views[v].anchors).map(([joint, p], j) => (
                  <div className="row" key={joint}>
                    <span className="grow">
                      {['Голова', 'Шея', 'Плечи', 'Талия', 'Бёдра', 'Колени', 'Стопы'][j]}
                    </span>
                    {(['x', 'y'] as const).map((k) => (
                      <label key={k} className="row">
                        {k}
                        <input
                          value={p[k]}
                          type="number"
                          onChange={(e) =>
                            adjust({
                              ...views,
                              [v]: {
                                ...views[v],
                                anchors: {
                                  ...views[v].anchors,
                                  [joint]: { ...p, [k]: +e.target.value },
                                },
                              },
                            })
                          }
                        />
                      </label>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </details>
          <div className="row">
            {(['line', 'mask'] as const).map((k) => (
              <button
                className="border grow"
                key={k}
                onClick={() =>
                  pickPng((c) => {
                    if (c.width !== src.width || c.height !== src.height)
                      throw Error('Размер должен совпадать с листом')
                    layers({ ...assets, [k]: c })
                  })
                }
              >
                {k === 'line' ? 'Контур PNG' : 'Альфа-маска PNG'}
              </button>
            ))}
          </div>
          <button className="primary" disabled={!valid} onClick={() => job('Создаю базу', apply)}>
            Применить базу
          </button>
        </>
      ) : (
        <div className="stack baseOverview">
          <Preview doc={doc} body />
          <small>
            {doc.base.name} · {doc.base.version} · {doc.base.canvas.width} × {doc.base.canvas.height} px
          </small>
          <HandContour onCopy={onCopy} />
          <small>
            Своя база получает отдельный гардероб. Встроенная база — «Форма 01» {base.version}.
          </small>
          <div className="row">
            <button
              className="primary"
              onClick={() =>
                pick('image/png,image/jpeg,image/webp', (f) =>
                  job('Подготовка манекена', async () => {
                    const c = await readPicture(f)
                    if (c.width < 8) throw Error('Нужен лист из четырёх видов')
                    source(c)
                    label(namesOf(f.name))
                    const pair = isolate(c, tol, white)
                    adjust(
                      inferViews(
                        ctx(pair.mask).getImageData(0, 0, c.width, c.height).data,
                        c.width,
                        c.height,
                      ),
                    )
                    layers(pair)
                  }),
                )
              }
            >
              <Upload />
              Загрузить свой рисунок
            </button>
            <button className="border" onClick={() => openPicker('.CltMBase')}>
              Открыть .CltMBase
            </button>
            <button onClick={() => job('Восстанавливаю базу', () => useBase(base))}>
              Вернуть встроенную базу
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
