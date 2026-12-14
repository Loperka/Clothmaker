import { create, fit, ctx, image, encode, type Canvas } from './images'
import { compose, type Mode, mannequin } from './render'
import { palette, refs } from './Inspector'
import { save } from './files'
import { baseFileName } from './store'
import type { ProjectFile, View } from './models'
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
export async function mood(d: ProjectFile) {
  const photos = refs(d),
    colors = palette(d),
    pic = await compose(d),
    N = Math.max(1, Math.ceil(photos.length / 8), Math.ceil(colors.length / 24))
  if (N > 1 && !confirm('Будет сохранено листов: ' + N + '. Продолжить?')) return false
  for (let page = 0; page < N; page++) {
    const board = create(3200, 2200),
      g = ctx(board)
    g.fillStyle = '#1A1A20'
    g.fillRect(0, 0, 3200, 2200)
    const text = (s: string, x: number, y: number, n: number, w: number, fill = '#eeedf5') => {
      g.fillStyle = fill
      g.font = '600 ' + n + 'px "Manrope Variable", sans-serif'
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
    const batch = photos.slice(page * 8, page * 8 + 8)
    for (let j = 0; j < batch.length; j++) {
      const p = batch[j],
        x = 1930 + (j % 2) * 610,
        y = 110 + Math.floor(j / 2) * 492
      g.fillStyle = '#28282F'
      g.fillRect(x, y, 562, 342)
      fit(board, await image(p.image), x, y, 562, 342)
      text(p.item + (p.caption ? ' • ' + p.caption : ''), x, y + 386, 30, 558)
      text(p.material, x, y + 425, 26, 558, '#b1acbf')
    }
    text(page + 1 + ' / ' + N, 2980, 2130, 29, 150, '#acabb9')
    if (!(await png(board, exportName(d) + ' - референсы' + (N > 1 ? ' ' + (page + 1) : ''))))
      return false
  }
  return true
}
