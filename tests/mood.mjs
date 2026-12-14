import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { button, open, save } from './projects.mjs'

export async function checkMood(openDemo) {
  const page = await openDemo()
  const { doc, zip, file } = await save(page)
  doc.name = 'Образцы'
  const item = doc.snapshots[0].item
  const caption = 'А\u0301'.repeat(1000)
  const material = 'Шёлк '.repeat(400)
  item.photos = [{ id: randomUUID(), image: item.thumb, caption, material }]
  zip.file('project.json', JSON.stringify(doc))
  await open(page, { ...file, buffer: await zip.generateAsync({ type: 'nodebuffer' }) })
  await button(page, doc.name).waitFor()

  // Observe the text drawn into exported PNGs, not the preview of the outfit.
  await page.evaluate(() => {
    window.legend = []
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (s, x, y, max) {
      if (this.canvas.width === 3200 && this.canvas.height === 2200 && x === 1930) {
        const m = this.measureText(s)
        window.legend.push({
          s,
          width: m.width,
          squeezed: max !== undefined && max < m.width,
          bottom: y + m.actualBoundingBoxDescent,
        })
      }
      return fill.apply(this, arguments)
    }
  })
  const downloads = [],
    prompts = []
  page.on('download', (d) => downloads.push(d))
  page.on('dialog', (d) => {
    prompts.push({ message: d.message(), files: downloads.length })
    return d.accept()
  })
  await button(page, 'Экспорт').click()
  await page.getByLabel('Что экспортировать').selectOption('mood')
  await Promise.all([page.waitForEvent('download'), button(page, 'Сохранить PNG').click()])
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const legend = await page.evaluate(() => window.legend)
  assert.ok(legend.every((line) => !line.squeezed && line.width <= 558 && line.bottom < 2078))
  assert.ok(legend.every((line) => !line.s.startsWith('\u0301')))
  const compact = (s) => s.replace(/\s/g, '')
  const content = legend
    .map((l) => l.s)
    .filter((s) => s !== 'Фото 1 · продолжение')
    .join('')
  assert.equal(compact(content), compact(item.name + ' • ' + caption + material))
  assert.ok(downloads.length > 1)
  assert.deepEqual(prompts, [
    { message: 'Будет сохранено листов: ' + downloads.length + '. Продолжить?', files: 0 },
  ])
  for (const [j, file] of downloads.entries()) {
    assert.ok(file.suggestedFilename().endsWith(' - референсы ' + (j + 1) + '.png'))
    const png = readFileSync(await file.path())
    assert.equal(png.readUInt32BE(16), 3200)
    assert.equal(png.readUInt32BE(20), 2200)
  }
  await page.close()
  console.log(
    'PASS',
    'Лист референсов: подпись и материал по 2000 символов, графемы, продолжения и нумерация',
  )
}
