import { descriptions, expressions, labels, fullName, type Description } from './character'
import { create, fit, ctx, image, content } from './images'
import { union } from './geometry'
import { compose } from './render'
import { palette } from './Inspector'
import type { ProjectFile, Rect } from './models'

export const sections = {
  title: 'Имя или название',
  portraits: 'Портреты',
  notes: 'Заметки и характер',
  palette: 'Палитра',
}
export type SheetOptions = Record<keyof typeof sections, boolean>
const ink = '#282737',
  accent = '#5b48a7',
  quiet = '#555265'
const font = (size: number, weight = 650) => weight + ' ' + size + 'px "Manrope Variable", sans-serif'
const graphemes = new Intl.Segmenter('ru', { granularity: 'grapheme' })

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
      if (g.measureText(word).width <= width) {
        line = word
        continue
      }
      line = ''
      for (const { segment } of graphemes.segment(word)) {
        if (line && g.measureText(line + segment).width > width) {
          out.push(line)
          line = ''
        }
        line += segment
      }
    }
    if (line) out.push(line)
  }
  return out
}

type Note = { label: string; body: string[] }
const lineHeight = 54
const columnHeight = (column: Note[], limit = Infinity) =>
  column.reduce((h, n) => h + 98 + Math.min(n.body.length, limit) * lineHeight, 0)

// Для больших карточек отводим две колонки под рисунком вместо растягивания
// самого манекена на всю высоту текста. Раздел не разбивается между колонками.
function layoutNotes(g: CanvasRenderingContext2D, fields: [string, string][]) {
  g.font = font(40, 500)
  const wrap = (width: number) => fields.map(([label, s]) => ({ label, body: lines(g, s, width) }))
  const side = wrap(980)
  const below = side.length > 1 && columnHeight(side) > 1480
  const width = below ? 1440 : 980
  let columns = [side]
  if (below) {
    const notes = wrap(width)
    let best = Infinity
    for (let i = 1; i < notes.length; i++) {
      const pair = [notes.slice(0, i), notes.slice(i)]
      const height = Math.max(...pair.map((col) => columnHeight(col)))
      if (height < best) {
        best = height
        columns = pair
      }
    }
  }

  // Сокращаем только печатный текст, не меняя карточку или размер шрифта.
  const shortened: string[] = []
  for (const column of columns) {
    const budget = below ? 1760 : 1640
    let limit = Math.floor(budget / lineHeight)
    while (columnHeight(column, limit) > budget) limit--
    for (const note of column) {
      if (note.body.length <= limit) continue
      shortened.push(note.label)
      note.body.length = limit
      const end = [...graphemes.segment(note.body[limit - 1])].map(({ segment }) => segment)
      while (end.length && g.measureText(end.join('') + '…').width > width) end.pop()
      note.body[limit - 1] = end.join('').trimEnd() + '…'
    }
  }
  return { columns, below, shortened, height: Math.max(...columns.map((col) => columnHeight(col))) }
}

// Считаем только полностью прозрачные поля. Проверяем по частям, не создавая
// ещё одной полноразмерной копии портрета в памяти при каждом экспорте.
const portraitBounds = new WeakMap<ImageBitmap, Rect | null>()
function visibleArea(pic: ImageBitmap) {
  const known = portraitBounds.get(pic)
  if (known !== undefined) return known
  const tile = create(Math.min(1024, pic.width), Math.min(1024, pic.height))
  const g = ctx(tile)
  const parts: Rect[] = []
  for (let y = 0; y < pic.height; y += tile.height) {
    for (let x = 0; x < pic.width; x += tile.width) {
      g.clearRect(0, 0, tile.width, tile.height)
      g.drawImage(pic, -x, -y)
      const r = content(tile)
      if (r) parts.push({ ...r, x: x + r.x, y: y + r.y })
    }
  }
  const area = parts.length ? union(parts) : null
  portraitBounds.set(pic, area)
  return area
}

export async function characterSheet(doc: ProjectFile, options: SheetOptions) {
  const c = doc.character
  const title = fullName(c) || doc.name
  const fields: [string, string][] = options.notes
    ? (Object.keys(descriptions) as Description[])
        .filter((k) => c[k].trim())
        .map((k) => [descriptions[k], c[k]])
    : []
  await document.fonts.load(
    font(40, 500),
    ['Лист персонажа', title, ...fields.map(([, s]) => s)].join(' '),
  )
  await document.fonts.ready
  const measure = ctx(create())
  measure.font = font(88, 800)
  const titleSize = Math.max(
    58,
    Math.min(88, Math.floor((88 * 2980) / measure.measureText(title).width)),
  )
  measure.font = font(titleSize, 800)
  const heading = options.title ? lines(measure, title, 2980) : []
  const step = Math.ceil(titleSize * 1.24)
  const top = heading.length ? 164 + heading.length * step : 92
  const notes = layoutNotes(measure, fields)
  const side = notes.height > 0 && !notes.below
  const width = side ? 1940 : 3000
  const bodyHeight = side ? 1150 : 1510
  const colors = options.palette ? palette(doc) : []
  const count = Math.floor(width / 240)
  const colorHeight = colors.length ? 100 + Math.ceil(colors.length / count) * 84 : 0
  const sceneEnd = top + bodyHeight + colorHeight
  const noteTop = notes.below ? sceneEnd + 52 : top
  const bottom = Math.max(sceneEnd, noteTop + notes.height)
  const height = bottom + (options.portraits ? 705 : 96)
  if (height > 10000) throw Error('Лист слишком длинный. Отключите палитру или один из разделов.')
  const board = create(3200, height)
  const g = ctx(board)
  const text = (s: string, x: number, y: number, size: number, color = ink, weight = 650) => {
    g.fillStyle = color
    g.font = font(size, weight)
    g.fillText(s, x, y)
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
    text('CLOTHMAKER     /     ЛИСТ ПЕРСОНАЖА', 104, 96, 32, accent, 800)
    heading.forEach((s, i) => text(s, 100, 130 + titleSize + i * step, titleSize, ink, 800))
  }
  panel(100, top, width, bodyHeight, '#eeeae4')
  // Всегда берём полную сцену, независимо от камеры, зеркала и режима просмотра.
  fit(board, await compose(doc), 132, top + 30, width - 64, bodyHeight - 60)
  notes.columns.forEach((column, i) => {
    const x = side ? 2120 : 100 + i * 1560
    let y = noteTop + 35
    for (const note of column) {
      text(note.label.toUpperCase(), x, y, 34, accent, 800)
      y += 56
      for (const line of note.body) {
        text(line, x, y, 40, ink, 500)
        y += lineHeight
      }
      y += 42
    }
  })
  if (colors.length) {
    text('ПАЛИТРА', 104, top + bodyHeight + 65, 34, accent, 800)
    colors.forEach((color, i) => {
      const x = 104 + (i % count) * (width / count),
        y = top + bodyHeight + 98 + Math.floor(i / count) * 84
      panel(x, y, 58, 58, color)
      g.strokeStyle = '#23223924'
      g.lineWidth = 2
      g.stroke()
      text(color, x + 74, y + 40, 31, quiet)
    })
  }
  if (options.portraits) {
    text('ЭМОЦИИ', 104, bottom + 74, 34, accent, 800)
    g.textAlign = 'center'
    for (const [i, slot] of expressions.entries()) {
      const x = 100 + i * 504,
        y = bottom + 110
      const ref = c.portraits[slot]
      panel(x, y, 480, 430, '#e8e6f0')
      const pic = ref && (await image(ref))
      const area = pic && visibleArea(pic)
      if (pic && area) {
        const scale = Math.min(448 / area.width, 398 / area.height)
        const w = area.width * scale,
          h = area.height * scale
        g.imageSmoothingQuality = 'high'
        g.drawImage(
          pic,
          area.x,
          area.y,
          area.width,
          area.height,
          x + (480 - w) / 2,
          y + (430 - h) / 2,
          w,
          h,
        )
      } else text('—', x + 240, y + 228, 40, '#898397')
      text(labels[slot], x + 240, y + 492, 38)
    }
  }
  return { board, shortened: notes.shortened }
}
