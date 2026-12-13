import type { Transform, Rect, Point, View, Slot, Joint, ViewSpec } from './models.ts'
export const directions: View[] = ['right', 'left', 'front', 'back']
export const names: Record<View, string> = {
  right: 'Профиль →',
  left: 'Профиль ←',
  front: 'Анфас',
  back: 'Спина',
}
export const slots: Record<Slot, string> = {
  head: 'Голова',
  neck: 'Шея',
  torso: 'Верх',
  arms: 'Руки',
  hands: 'Кисти',
  legs: 'Низ',
  feet: 'Обувь',
  back: 'За спиной',
}
export const anchors: Record<Slot, Joint> = {
  head: 'head',
  neck: 'neck',
  torso: 'shoulders',
  arms: 'shoulders',
  hands: 'hips',
  legs: 'waist',
  feet: 'feet',
  back: 'shoulders',
}
export const neutral = (): Transform => ({
  dx: 0,
  dy: 0,
  scaleX: 1,
  scaleY: 1,
  rotation: 0,
  flipX: false,
  flipY: false,
})
export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))
export const angle = (a: number) => (a > 180 || a < -180 ? ((((a + 180) % 360) + 360) % 360) - 180 : a)
export function delta(t: Transform, from: Transform, to: Transform): Transform {
  return {
    dx: t.dx + to.dx - from.dx,
    dy: t.dy + to.dy - from.dy,
    rotation: angle(t.rotation + to.rotation - from.rotation),
    scaleX: clamp((t.scaleX * to.scaleX) / from.scaleX, 0.01, 50),
    scaleY: clamp((t.scaleY * to.scaleY) / from.scaleY, 0.01, 50),
    flipX: from.flipX !== to.flipX ? !t.flipX : t.flipX,
    flipY: from.flipY !== to.flipY ? !t.flipY : t.flipY,
  }
}
export function local(p: Point, pivot: Point, t: Transform, inverse = false): Point {
  const a = (t.rotation * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a),
    sx = t.scaleX * (t.flipX ? -1 : 1),
    sy = t.scaleY * (t.flipY ? -1 : 1)
  const x = p.x - pivot.x - (inverse ? t.dx : 0),
    y = p.y - pivot.y - (inverse ? t.dy : 0)
  return inverse
    ? { x: (c * x + s * y) / sx + pivot.x, y: (-s * x + c * y) / sy + pivot.y }
    : { x: c * x * sx - s * y * sy + pivot.x + t.dx, y: s * x * sx + c * y * sy + pivot.y + t.dy }
}
export function union(rs: Rect[]): Rect {
  const x = Math.min(...rs.map((r) => r.x)),
    y = Math.min(...rs.map((r) => r.y))
  return {
    x,
    y,
    width: Math.max(...rs.map((r) => r.x + r.width)) - x,
    height: Math.max(...rs.map((r) => r.y + r.height)) - y,
  }
}
export function bounds(data: Uint8ClampedArray, w: number, h: number): Rect | undefined {
  let x = w,
    y = h,
    X = -1,
    Y = -1
  for (let j = 0; j < h; j++)
    for (let i = 0, k = j * w * 4 + 3; i < w; i++, k += 4)
      if (data[k]) {
        if (i < x) x = i
        if (i > X) X = i
        if (j < y) y = j
        Y = j
      }
  if (X >= 0) return { x, y, width: X - x + 1, height: Y - y + 1 }
}
export function validCuts(cuts: number[], width: number) {
  return (
    cuts.length === 3 && cuts.every((x, i) => Number.isInteger(x) && x > (cuts[i - 1] ?? 0) && x < width)
  )
}
export function layout(
  w: number,
  h: number,
  cuts = [Math.round((w * 400) / 1920), Math.round((w * 800) / 1920), Math.round((w * 1360) / 1920)],
) {
  if (!validCuts(cuts, w)) throw Error('Разделители должны быть целыми пикселями по возрастанию')
  const b = [0, ...cuts, w]
  return Object.fromEntries(
    directions.map((v, i) => {
      const x = b[i],
        width = b[i + 1] - x
      const at = (y: number) => ({ x: Math.round(width / 2), y: Math.round((y * h) / 1080) })
      return [
        v,
        {
          rect: { x, y: 0, width, height: h },
          anchors: {
            head: at(108),
            neck: at(188),
            shoulders: at(224),
            waist: at(382),
            hips: at(502),
            knees: at(728),
            feet: at(967),
          },
        },
      ]
    }),
  ) as Record<View, ViewSpec>
}
export function canonical(v: any): string {
  return v && typeof v === 'object'
    ? Array.isArray(v)
      ? '[' + v.map(canonical).join(',') + ']'
      : '{' +
        Object.keys(v)
          .sort()
          .map((k) => JSON.stringify(k) + ':' + canonical(v[k]))
          .join(',') +
        '}'
    : JSON.stringify(v)
}
// The three widest internal gutters separate views. Ignore tiny isolated marks.
// If not enough gutters exist, keep a visible, editable starting layout.
export function inferViews(alpha: Uint8ClampedArray, w: number, h: number) {
  const counts = new Uint32Array(w)
  for (let y = 0; y < h; y++)
    for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) if (alpha[i] > 32) counts[x]++
  const used = (x: number) => counts[x] > Math.min(h * 0.003, 4)
  const gaps: { center: number; width: number }[] = []
  let last = -1
  for (let x = 0; x < w; x++)
    if (used(x)) {
      if (last >= 0 && x - last > Math.max(1, w * 0.003))
        gaps.push({ center: Math.round((x + last) / 2), width: x - last - 1 })
      last = x
    }
  const cuts = gaps
    .sort((a, b) => b.width - a.width)
    .slice(0, 3)
    .map((g) => g.center)
    .sort((a, b) => a - b)
  const out = layout(w, h, cuts.length === 3 ? cuts : undefined)
  for (const v of directions) {
    const r = out[v].rect
    let l = r.x,
      right = r.x + r.width - 1
    while (l <= right && !used(l)) l++
    while (right > l && !used(right)) right--
    if (l < right)
      for (const p of Object.values(out[v].anchors)) p.x = Math.round((l + right + 1) / 2) - r.x
  }
  return out
}
