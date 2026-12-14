import { useEffect, useState } from 'react'
import { directions, local, names } from './geometry'
import { content, create, ctx, type Canvas } from './images'
import type { Instance, ProjectFile, Rect, View } from './models'
import { info, lookup, sprite, transform } from './render'

// The renderer caches a separate sprite for each mask. Keep only the tight
// ink bounds, and never keep a discarded sprite alive just for a warning.
const ink = new WeakMap<Canvas, Rect | null>()

async function outside(doc: ProjectFile, item: Instance, view: View) {
  const frame = doc.base.views[view].rect
  const pose = item.transforms[view]
  if (!pose) return false
  // The common case needs no image decoding or readback, even for large imports.
  if (
    !pose.dx &&
    !pose.dy &&
    !pose.rotation &&
    !pose.flipX &&
    !pose.flipY &&
    pose.scaleX === 1 &&
    pose.scaleY === 1 &&
    lookup(doc, item).views[view]?.parts.every(
      ({ rect }) => rect.x + rect.width <= frame.width && rect.y + rect.height <= frame.height,
    )
  )
    return false
  let painted = false
  for (const row of doc.rows) {
    if (row.kind !== 'part' || row.instanceId !== item.id || row.view !== view || !row.visible) continue
    const { p, iv, it, t } = info(doc, row)
    const art = await sprite(p, item, it, row.mask)
    if (!ink.has(art)) ink.set(art, content(art) ?? null)
    const box = ink.get(art)
    if (!box) continue // A wholly erased part hasn't moved out of the frame.
    painted = true
    const corners = [0, box.width].flatMap((dx) =>
      [0, box.height].map((dy) =>
        local({ x: p.rect.x + box.x + dx, y: p.rect.y + box.y + dy }, iv.pivot, t),
      ),
    )
    const xs = corners.map((c) => c.x),
      ys = corners.map((c) => c.y)
    const left = Math.max(0, Math.floor(Math.min(...xs))),
      top = Math.max(0, Math.floor(Math.min(...ys)))
    const right = Math.min(frame.width, Math.ceil(Math.max(...xs))),
      bottom = Math.min(frame.height, Math.ceil(Math.max(...ys)))
    if (left >= right || top >= bottom) continue
    if (corners.every((pt) => pt.x >= 0 && pt.y >= 0 && pt.x <= frame.width && pt.y <= frame.height))
      return false

    // A rotated corner or a gap in a mask may intersect the frame even
    // when the art doesn't. Probe only the overlap using render's transform.
    const crop = create(right - left, bottom - top),
      g = ctx(crop)
    g.translate(-left, -top)
    transform(g, iv.pivot, t)
    g.drawImage(art, p.rect.x, p.rect.y)
    if (content(crop)) return false
  }
  return painted
}

export function FrameNotice({
  doc,
  active,
  view,
}: {
  doc: ProjectFile
  active: Instance
  view: View | 'all'
}) {
  const [label, show] = useState('')
  useEffect(() => {
    show('')
    let current = true
    const views = view === 'all' ? directions : [view]
    // Wait for input/drag to settle, not one pixel read per pointermove.
    const timer = setTimeout(() => {
      void Promise.all(views.map(async (v) => ((await outside(doc, active, v)) ? names[v] : '')))
        .then((result) => {
          if (!current) return
          const missed = result.filter(Boolean)
          show(missed.length === directions.length ? 'все ракурсы' : missed.join(', '))
        })
        .catch(() => {}) // Stage reports unavailable assets; don't replace its message.
    }, 120)
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [doc, active, view])
  const hint = active.locked
    ? 'Слой заблокирован'
    : view === 'all'
      ? 'Выберите ракурс'
      : 'Измените X/Y или сбросьте посадку'
  return label ? (
    <div className="frameNotice" role="status">
      За кадром: {label} · {hint}
    </div>
  ) : null
}
