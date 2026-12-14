import { create, fit, ctx, image, encode, type Canvas } from './images'
import { compose, type Mode, mannequin } from './render'
import { palette, refs } from './Inspector'
import { save } from './files'
import { baseFileName } from './store'
import { lines } from './sheetText'
import type { ProjectFile, View, ImageRef } from './models'
import { names } from './geometry'
import { exportName } from './looks'
export const png = async (c: Canvas, title: string) =>
  save(title + '.png', await (await encode(c)).arrayBuffer())
export async function sheet(d: ProjectFile, v?: View, mode: Mode = 'color', clothes?: 'all' | 'cut') {
  return png(
    await compose(d, mode, v, clothes),
    exportName(d) +
      (v ? ' - ' + names[v].replace('→', 'вправо').replace('←', 'влево') : '') +
      (clothes ? ' - одежда' : '') +
      { color: '', tone: ' - тон', silhouette: ' - силуэт' }[mode],
  )
}
export async function template(d: ProjectFile) {
  return png(await mannequin(d.base), baseFileName(d.base) + ' - шаблон')
}
const font = (size: number) => '600 ' + size + 'px "Manrope Variable", sans-serif'
const lineHeight = 39
type CaptionLine = { text: string; size: number }
type Cell = {
  x: number
  y: number
  image?: ImageRef
  number: number
  lines: CaptionLine[]
}

async function photoPages(photos: ReturnType<typeof refs>) {
  const pages: Cell[][] = [[]]
  if (!photos.length) return pages
  await document.fonts.load(
    font(30),
    photos.map((p) => [p.item, p.caption, p.material].join(' ')).join(' '),
  )
  const g = ctx(create())
  const wrap = (text: string, size: number) => {
    g.font = font(size)
    return lines(g, text, 558).map((text) => ({ text, size }))
  }
  // Retain the original four rows for short captions. A longer pair grows together.
  const row = 492,
    available = 4 * row
  let used = 0
  for (let i = 0; i < photos.length; i += 2) {
    const pair = photos
      .slice(i, i + 2)
      .map((p) => [...wrap(p.item + (p.caption ? ' • ' + p.caption : ''), 30), ...wrap(p.material, 26)])
    const total = Math.max(...pair.map((p) => p.length))
    for (let offset = 0; offset < total;) {
      // Only a legend exceeding an entire page continues without repeating the photo.
      const first = offset ? 72 : 386
      const capacity = 1 + Math.floor((available - first - 45) / lineHeight)
      const count = Math.min(total - offset, capacity)
      const height = Math.max(offset ? 0 : row, first + (count - 1) * lineHeight + 45)
      if (used + height > available) {
        pages.push([])
        used = 0
      }
      pair.forEach((legend, j) => {
        if (offset >= legend.length) return
        pages.at(-1)!.push({
          x: 1930 + j * 610,
          y: 110 + used,
          image: offset ? undefined : photos[i + j].image,
          number: i + j + 1,
          lines: legend.slice(offset, offset + count),
        })
      })
      used += height
      offset += count
    }
  }
  return pages
}
export async function mood(d: ProjectFile) {
  const photos = refs(d),
    colors = palette(d),
    pages = await photoPages(photos),
    N = Math.max(pages.length, Math.ceil(colors.length / 24))
  if (N > 1 && !confirm('Будет сохранено листов: ' + N + '. Продолжить?')) return false
  const pic = await compose(d)
  for (let page = 0; page < N; page++) {
    const board = create(3200, 2200),
      g = ctx(board)
    g.fillStyle = '#1A1A20'
    g.fillRect(0, 0, 3200, 2200)
    const text = (s: string, x: number, y: number, n: number, w: number, fill = '#eeedf5') => {
      g.fillStyle = fill
      g.font = font(n)
      g.fillText(s, x, y, w)
    }
    text('CLOTHMAKER     /     ' + d.base.name.toUpperCase(), 104, 120, 31, 1580, '#AE9FFF')
    text(exportName(d), 100, 254, 88, 1670)
    const wide = photos.length === 0 ? 3000 : 1730
    g.fillStyle = '#f8f6f1'
    g.fillRect(100, 335, wide, 1260)
    fit(board, pic, 132, 364, wide - 64, 1200)
    text('ПАЛИТРА', 102, 1710, 30, 1700, '#A7A4BB')
    colors.slice(page * 24, page * 24 + 24).forEach((c, j) => {
      const x = 105 + (j % 8) * 215,
        y = 1815 + Math.floor(j / 8) * 102
      g.fillStyle = c
      g.beginPath()
      g.arc(x + 26, y - 11, 28, 0, 2 * Math.PI)
      g.fill()
      text(c, x + 70, y, 28, 138)
    })
    for (const cell of pages[page] ?? []) {
      const { x, y } = cell
      if (cell.image) {
        g.fillStyle = '#28282F'
        g.fillRect(x, y, 562, 342)
        fit(board, await image(cell.image), x, y, 562, 342)
      } else {
        text('Фото ' + cell.number + ' · продолжение', x, y + 28, 26, 558, '#AE9FFF')
      }
      const top = y + (cell.image ? 386 : 72)
      cell.lines.forEach((line, j) => {
        text(
          line.text,
          x,
          top + j * lineHeight,
          line.size,
          558,
          line.size === 26 ? '#b1acbf' : '#eeedf5',
        )
      })
    }
    text(page + 1 + ' / ' + N, 2980, 2130, 29, 150, '#acabb9')
    if (!(await png(board, exportName(d) + ' - референсы' + (N > 1 ? ' ' + (page + 1) : ''))))
      return false
  }
  return true
}
