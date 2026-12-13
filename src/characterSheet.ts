import { descriptions, expressions, labels, fullName, type Description } from './character'
import { create, fit, ctx, image } from './images'
import { compose } from './render'
import { palette } from './Inspector'
import type { ProjectFile } from './models'

export const sections = {
  title: 'Имя или название',
  portraits: 'Портреты',
  notes: 'Заметки и характер',
  palette: 'Палитра',
}
export type SheetOptions = Record<keyof typeof sections, boolean>
const ink = '#282737',
  accent = '#6452b8',
  quiet = '#615e70'
const font = (size: number, weight = 650) => weight + ' ' + size + 'px "Manrope Variable", sans-serif'

function lines(g: CanvasRenderingContext2D, value: string, width: number) {
  const out: string[] = []
  for (const paragraph of value.trim().split(/\n+/)) {
    let line = ''
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word
      if (g.measureText(next).width <= width) {
        line = next
        continue
      }
      if (line) out.push(line)
      line = ''
      for (const char of word) {
        if (g.measureText(line + char).width > width) {
          out.push(line)
          line = ''
        }
        line += char
      }
    }
    if (line) out.push(line)
  }
  return out
}

export async function characterSheet(doc: ProjectFile, options: SheetOptions) {
  await document.fonts.ready
  const c = doc.character
  const measure = ctx(create())
  measure.font = font(34, 500)
  const notes = options.notes
    ? (Object.keys(descriptions) as Description[])
        .filter((k) => c[k].trim())
        .map((k) => ({ label: descriptions[k], body: lines(measure, c[k], 860) }))
    : []
  const colors = options.palette ? palette(doc) : []
  const top = options.title ? 282 : 92
  const width = notes.length ? 2010 : 3000
  const count = Math.floor(width / 228)
  const colorHeight = colors.length ? 100 + Math.ceil(colors.length / count) * 84 : 0
  const bodyHeight = Math.max(
    notes.length ? 1180 : 1510,
    notes.reduce((sum, n) => sum + 92 + n.body.length * 48, 0) - colorHeight,
  )
  const bottom = top + bodyHeight + colorHeight
  const height = bottom + (options.portraits ? 705 : 96)
  if (height > 10000)
    throw Error('Лист слишком длинный. Сократите заметки или отключите один из разделов.')
  const board = create(3200, height)
  const g = ctx(board)
  const text = (
    s: string,
    x: number,
    y: number,
    size: number,
    color = ink,
    weight = 650,
    maxWidth = 3000,
  ) => {
    g.fillStyle = color
    g.font = font(size, weight)
    g.fillText(s, x, y, maxWidth)
  }
  const panel = (x: number, y: number, w: number, h: number, fill: string) => {
    g.fillStyle = fill
    g.beginPath()
    g.roundRect(x, y, w, h, 28)
    g.fill()
  }
  g.fillStyle = '#faf9f6'
  g.fillRect(0, 0, 3200, height)
  if (options.title) {
    text('CLOTHMAKER     /     ЛИСТ ПЕРСОНАЖА', 104, 96, 28, accent, 800)
    text(fullName(c) || doc.name, 100, 216, 88, ink, 800)
  }
  panel(100, top, width, bodyHeight, '#eeeae4')
  // Всегда берём полную сцену, независимо от камеры, зеркала и режима просмотра.
  fit(board, await compose(doc), 132, top + 30, width - 64, bodyHeight - 60)
  let y = top + 32
  for (const note of notes) {
    text(note.label.toUpperCase(), 2210, y, 26, accent, 800)
    y += 51
    for (const line of note.body) {
      text(line, 2210, y, 34, ink, 500, 865)
      y += 48
    }
    y += 41
  }
  if (colors.length) {
    text('ПАЛИТРА', 104, top + bodyHeight + 65, 26, accent, 800)
    colors.forEach((color, i) => {
      const x = 104 + (i % count) * 228,
        y = top + bodyHeight + 98 + Math.floor(i / count) * 84
      panel(x, y, 58, 58, color)
      g.strokeStyle = '#23223924'
      g.lineWidth = 2
      g.stroke()
      text(color, x + 74, y + 40, 29, quiet)
    })
  }
  if (options.portraits) {
    text('ЭМОЦИИ', 104, bottom + 74, 26, accent, 800)
    for (const [i, slot] of expressions.entries()) {
      const x = 100 + i * 504,
        y = bottom + 110
      const ref = c.portraits[slot]
      panel(x, y, 480, 430, '#edebf3')
      if (ref) fit(board, await image(ref), x + 12, y + 12, 456, 406)
      else text('—', x + 220, y + 228, 40, '#a8a2b8')
      text(labels[slot], x + 4, y + 492, 34)
    }
  }
  return board
}
