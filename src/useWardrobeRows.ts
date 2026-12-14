import { useLayoutEffect, useRef, useState } from 'react'

const columns = 2 // .cards in styles.css; a row has two same-sized thumbnails at every breakpoint.
const overscan = 6

// Keep the normal grid for small packs. In large grids the first and last
// rows provide native Tab/Shift+Tab entry points. The active button and its
// two adjacent rows stay in the DOM even if a wheel/touch scroll passes it.
export function useWardrobeRows(items: { k: string }[]) {
  const ref = useRef<HTMLDivElement>(null)
  const [focus, pin] = useState('')
  const [range, setRange] = useState({ from: 0, to: 20 })
  const windowed = items.length > 40
  const rows = Math.ceil(items.length / columns)
  const first = items[0]?.k

  useLayoutEffect(() => {
    if (!windowed) return
    const grid = ref.current!
    const sample = grid.querySelector<HTMLElement>('.card')!
    let pitch = 0

    const update = () => {
      if (!pitch) return
      const top = Math.floor(grid.scrollTop / pitch)
      const from = Math.max(0, top - overscan)
      const to = Math.min(rows, top + Math.ceil(grid.clientHeight / pitch) + 1 + overscan)
      setRange((r) => (r.from === from && r.to === to ? r : { from, to }))
    }

    const measure = () => {
      // align-items:start gives the sample its intrinsic height, even
      // when the grid still has the previous breakpoint's track size.
      const height = sample.getBoundingClientRect().height
      if (!height) return
      const next = height + parseFloat(getComputedStyle(grid).rowGap)
      const anchor = pitch ? grid.scrollTop / pitch : 0
      grid.style.gridAutoRows = height + 'px'
      if (pitch && pitch !== next) grid.scrollTop = anchor * next
      pitch = next
      update()
    }

    measure()
    const size = new ResizeObserver(measure)
    size.observe(grid)
    size.observe(sample)
    grid.addEventListener('scroll', update, { passive: true })
    return () => {
      grid.removeEventListener('scroll', update)
      size.disconnect()
      grid.style.removeProperty('grid-auto-rows')
    }
  }, [windowed, first, rows])

  const kept = new Set([0, rows - 1])
  if (windowed) {
    for (let row = range.from; row < range.to; row++) kept.add(row)
    const active = focus ? items.findIndex((it) => it.k === focus) : -1
    if (active >= 0) {
      const row = Math.floor(active / columns)
      kept
        .add(row - 1)
        .add(row)
        .add(row + 1)
    }
  }
  const indices = windowed
    ? [...kept]
        .filter((r) => r >= 0 && r < rows)
        .sort((a, b) => a - b)
        .flatMap((r) =>
          Array.from(
            { length: Math.min(columns, items.length - r * columns) },
            (_, i) => r * columns + i,
          ),
        )
    : items.map((_, i) => i)

  return {
    ref,
    indices,
    style: windowed ? ({ alignItems: 'start', overflowAnchor: 'none' } as const) : undefined,
    card: (index: number) => ({
      role: 'listitem',
      'aria-posinset': index + 1,
      'aria-setsize': items.length,
      style: windowed ? { gridRowStart: Math.floor(index / columns) + 1 } : undefined,
      onFocus: windowed ? () => pin(items[index].k) : undefined,
    }),
  }
}
