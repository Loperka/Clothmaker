import { create, ctx, image, copy, fit, raster, content, type Canvas } from './images'
import type { Part, Instance, Row, View, ProjectFile, Item, BaseFile, Transform, Rect } from './models'
import { directions, local } from './geometry'
type RenderScene = Pick<ProjectFile, 'base' | 'rows' | 'instances' | 'snapshots'>
export type Mode = 'color' | 'silhouette' | 'tone'
export type Piece = Extract<Row, { kind: 'part' }>
export type Stroke = { row: Piece; canvas: Canvas }
export function lookup(d: RenderScene, i: Instance) {
  return d.snapshots.find((s) => s.id === i.snapshotId)!.item
}
export function info(d: RenderScene, r: Piece) {
  const i = d.instances.find((i) => i.id === r.instanceId)!,
    it = lookup(d, i),
    iv = it.views[r.view]!,
    p = iv.parts.find((p) => p.id === r.partId)!
  return { i, it, iv, p, t: i.transforms[r.view]! }
}
export const rowKey = (r: Piece) => r.view + r.partId + r.instanceId
export function tint(c: Canvas, hsl: Instance['hsl']) {
  const { hue, saturation, lightness } = hsl
  if (!hue && saturation === 100 && lightness === 100) return
  const g = ctx(c),
    pic = g.getImageData(0, 0, c.width, c.height),
    a = pic.data
  for (let k = 0; k < a.length; k += 4) {
    if (!a[k + 3]) continue
    const r = a[k] / 255,
      g = a[k + 1] / 255,
      b = a[k + 2] / 255,
      M = Math.max(r, g, b),
      m = Math.min(r, g, b),
      l = (m + M) / 2,
      d = M - m
    const h =
      ((!d ? 0 : M === r ? (g - b) / d : M === g ? 2 + (b - r) / d : 4 + (r - g) / d) + hue / 60 + 12) %
      6
    const s = d === 0 ? 0 : Math.min(1, ((d / (1 - Math.abs(2 * l - 1))) * saturation) / 100)
    const L = Math.min(1, (l * lightness) / 100),
      C = (1 - Math.abs(2 * L - 1)) * s,
      low = L - C / 2
    for (let j = 0; j < 3; j++)
      a[k + j] = (low + C * Math.max(0, Math.min(1, Math.abs(((h + 6 - j * 2) % 6) - 3) - 1))) * 255
  }
  g.putImageData(pic, 0, 0)
}
const sprites = new Map<string, Canvas>()
let memory = 0
export async function sprite(p: Part, i: Instance, it: Item, mask?: Piece['mask'], stroke?: Canvas) {
  const key = JSON.stringify([p.art, i.colors, i.hsl, mask])
  if (!stroke && sprites.has(key)) {
    const c = sprites.get(key)!
    sprites.delete(key)
    sprites.set(key, c)
    return c
  }
  const c = create(p.rect.width, p.rect.height),
    g = ctx(c)
  if (p.art.mode === 'flat') g.drawImage(await image(p.art.image), 0, 0)
  else
    for (const f of p.art.fills) {
      const z = create(c.width, c.height),
        zg = ctx(z)
      zg.drawImage(await image(f.mask), 0, 0)
      zg.globalCompositeOperation = 'source-in'
      zg.fillStyle = i.colors[f.zoneId] || it.zones.find((q) => q.id === f.zoneId)!.defaultColor
      zg.fillRect(0, 0, z.width, z.height)
      g.drawImage(z, 0, 0)
    }
  tint(c, i.hsl)
  if (p.art.mode === 'ink') g.drawImage(await image(p.art.line), 0, 0)
  if (mask || stroke) {
    g.globalCompositeOperation = 'destination-out'
    g.drawImage(stroke || (await image(mask!)), 0, 0)
    g.globalCompositeOperation = 'source-over'
  }
  if (!stroke && !sprites.has(key)) {
    memory += c.width * c.height * 4
    sprites.set(key, c)
    while (memory > 110 * 1024 * 1024 && sprites.size > 1) {
      const [k, v] = sprites.entries().next().value!
      memory -= v.width * v.height * 4
      sprites.delete(k)
    }
  }
  return c
}
export function transform(g: CanvasRenderingContext2D, p: { x: number; y: number }, t: Transform) {
  g.translate(t.dx + p.x, t.dy + p.y)
  g.rotate((t.rotation * Math.PI) / 180)
  g.scale(t.scaleX * (t.flipX ? -1 : 1), t.scaleY * (t.flipY ? -1 : 1))
  g.translate(-p.x, -p.y)
}
export async function mannequin(b: BaseFile) {
  const c = create(b.canvas.width, b.canvas.height),
    g = ctx(c)
  g.drawImage(await image(b.bodyMask), 0, 0)
  g.globalCompositeOperation = 'source-in'
  g.fillStyle = b.bodyColor
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'source-over'
  g.drawImage(await image(b.line), 0, 0)
  return c
}
type HandLayer = { canvas: Canvas; bounds: Partial<Record<View, Rect | null>> }
const hands = new WeakMap<BaseFile, HandLayer>()

// Only inspect the hand-mask crop for this view, never allocate a second sheet.
// Track the visible alpha of gloves: a later sleeve or body can cover them.
function gloveProbe(layer: HandLayer, view: View, rect: Rect) {
  if (!(view in layer.bounds)) layer.bounds[view] = content(layer.canvas, rect) ?? null
  const area = layer.bounds[view]
  if (!area) return
  const probe = ctx(create(area.width, area.height))
  probe.translate(-rect.x - area.x, -rect.y - area.y)
  probe.globalCompositeOperation = 'destination-out'
  return probe
}

const bodies = new WeakMap<BaseFile, Promise<Canvas>>()
export async function compose(
  d: RenderScene,
  mode: Mode = 'color',
  view?: View,
  clothing?: 'cut' | 'all',
  stroke?: Stroke,
) {
  const b = d.base
  const c = create(b.canvas.width, b.canvas.height),
    g = ctx(c)
  const probes = new Map<View, CanvasRenderingContext2D>()
  let overlay: HandLayer | undefined
  if (b.handMask && clothing !== 'all' && d.rows.some((r) => r.kind === 'body' && r.visible)) {
    overlay = hands.get(b)
    if (!overlay) {
      const canvas = await mannequin(b)
      const ink = ctx(canvas)
      ink.globalCompositeOperation = 'destination-in'
      ink.drawImage(await image(b.handMask), 0, 0)
      overlay = { canvas, bounds: {} }
      hands.set(b, overlay)
    }
  }
  for (const r of d.rows) {
    if (r.kind === 'body') {
      const drawBody = (body: Canvas | ImageBitmap) => {
        g.drawImage(body, 0, 0)
        for (const probe of probes.values()) probe.drawImage(body, 0, 0)
      }
      if (clothing === 'cut') {
        g.globalCompositeOperation = 'destination-out'
        drawBody(await image(b.bodyMask))
        g.globalCompositeOperation = 'source-over'
      }
      if (!clothing && r.visible) {
        if (!bodies.has(b)) bodies.set(b, mannequin(b))
        drawBody(await bodies.get(b)!)
      }
    } else if (r.visible && (!view || r.view === view)) {
      const { i, it, iv, p, t } = info(d, r)
      if (!i.visible || !i.opacity) continue
      const sp = await sprite(
        p,
        i,
        it,
        r.mask,
        stroke && rowKey(stroke.row) === rowKey(r) ? stroke.canvas : undefined,
      )
      const vr = b.views[r.view].rect
      g.save()
      g.translate(vr.x, vr.y)
      g.beginPath()
      g.rect(0, 0, vr.width, vr.height)
      g.clip()
      transform(g, iv.pivot, t)
      g.globalAlpha = i.opacity
      g.drawImage(sp, p.rect.x, p.rect.y)
      let probe = probes.get(r.view)
      if (overlay && !probe && it.slot === 'hands') {
        probe = gloveProbe(overlay, r.view, vr)
        if (probe) probes.set(r.view, probe)
      }
      if (probe) {
        const m = g.getTransform()
        probe.save()
        probe.transform(m.a, m.b, m.c, m.d, m.e, m.f)
        if (it.slot === 'hands') probe.globalCompositeOperation = 'source-over'
        probe.globalAlpha = i.opacity
        probe.drawImage(sp, p.rect.x, p.rect.y)
        probe.restore()
      }
      g.restore()
    }
  }
  if (overlay) {
    g.save()
    if (clothing === 'cut') g.globalCompositeOperation = 'destination-out'
    if (!probes.size) g.drawImage(overlay.canvas, 0, 0)
    else
      for (const v of directions) {
        if (view && view !== v) continue
        const probe = probes.get(v)
        if (probe) {
          // A transformed or masked-out glove can miss the hand even within its bounds.
          probe.globalCompositeOperation = 'destination-in'
          probe.drawImage(overlay.canvas, 0, 0)
          if (content(probe.canvas)) continue
        }
        const { x, y, width, height } = b.views[v].rect
        g.drawImage(overlay.canvas, x, y, width, height, x, y, width, height)
      }
    g.restore()
  }
  const result = view ? copy(c, b.views[view].rect) : c,
    rc = ctx(result)
  if (mode === 'silhouette') {
    rc.globalCompositeOperation = 'source-in'
    rc.fillStyle = '#000'
    rc.fillRect(0, 0, result.width, result.height)
    rc.globalCompositeOperation = 'source-over'
  }
  if (mode === 'tone') {
    const pic = rc.getImageData(0, 0, result.width, result.height),
      a = pic.data
    for (let k = 0; k < a.length; k += 4)
      a[k] = a[k + 1] = a[k + 2] = a[k] * 0.2126 + a[k + 1] * 0.7152 + a[k + 2] * 0.0722
    rc.putImageData(pic, 0, 0)
  }
  return result
}
export function maskPoint(d: ProjectFile, r: Piece, pos: { x: number; y: number }) {
  const { t, iv, p } = info(d, r),
    vr = d.base.views[r.view].rect
  const pt = local({ x: pos.x - vr.x, y: pos.y - vr.y }, iv.pivot, t, true)
  return { x: pt.x - p.rect.x, y: pt.y - p.rect.y }
}
// Compare the local alpha, not PNG bytes or the current screen: another layer
// may cover this part. Even a one-step change on a soft edge is significant.
export async function maskEffect(d: ProjectFile, r: Piece, mask: Canvas, dirty: Rect) {
  const x = Math.max(0, dirty.x),
    y = Math.max(0, dirty.y),
    endX = Math.min(mask.width, dirty.x + dirty.width),
    endY = Math.min(mask.height, dirty.y + dirty.height)
  if (endX <= x || endY <= y) return 'skip'

  const { p, i, it } = info(d, r)
  const art = ctx(await sprite(p, i, it)),
    next = ctx(mask)
  const original = r.mask && (await image(r.mask))
  // Inspect only the stroke bounds in small tiles; never copy a full-size mask.
  function differs(left: number, top: number, right: number, bottom: number, old?: ImageBitmap) {
    const size = 256
    const copy = old && ctx(create(Math.min(size, right - left), Math.min(size, bottom - top)))
    if (copy) copy.globalCompositeOperation = 'copy'
    for (let v = top; v < bottom; v += size)
      for (let u = left; u < right; u += size) {
        const w = Math.min(size, right - u),
          h = Math.min(size, bottom - v)
        if (old && copy) copy.drawImage(old, u, v, w, h, 0, 0, w, h)
        const before = copy?.getImageData(0, 0, w, h).data,
          after = next.getImageData(u, v, w, h).data,
          source = art.getImageData(u, v, w, h).data
        for (let k = 3; k < after.length; k += 4) {
          if (!source[k]) continue
          if (after[k]) remains = true
          if (after[k] !== (before?.[k] ?? 0)) return true
        }
      }
    return false
  }
  let remains = false
  if (!differs(x, y, endX, endY, original)) return 'skip'
  // Only a possible final restoration needs a scan for marks elsewhere.
  return remains || differs(0, 0, mask.width, mask.height) ? 'write' : 'clear'
}
export async function hit(d: ProjectFile, pos: { x: number; y: number }, v: View) {
  for (const r of [...d.rows].reverse()) {
    if (r.kind === 'body' || r.view !== v || !r.visible) continue
    const { i, it, p } = info(d, r)
    if (!i.visible || i.locked || !i.opacity) continue
    const { x, y } = maskPoint(d, r, pos)
    if (x < 0 || y < 0 || x >= p.rect.width || y >= p.rect.height) continue
    if (
      ctx(await sprite(p, i, it, r.mask)).getImageData(Math.floor(x), Math.floor(y), 1, 1).data[3] *
        i.opacity >
      10
    )
      return r
  }
}
export async function thumbnail(it: Item) {
  const v = it.views.front || Object.values(it.views)[0]!
  const rs = v.parts.map((p) => p.rect)
  const x = Math.min(...rs.map((r) => r.x)),
    y = Math.min(...rs.map((r) => r.y))
  const c = create(
    Math.max(...rs.map((r) => r.x + r.width)) - x,
    Math.max(...rs.map((r) => r.y + r.height)) - y,
  )
  const i = {
    colors: Object.fromEntries(it.zones.map((z) => [z.id, z.defaultColor])),
    hsl: { hue: 0, saturation: 100, lightness: 100 },
  } as Instance
  for (const part of v.parts)
    ctx(c).drawImage(await sprite(part, i, it), part.rect.x - x, part.rect.y - y)
  const out = create(290, 270)
  fit(out, c, 6, 6, 278, 258)
  return raster(out, true)
}
