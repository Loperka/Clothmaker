import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { button, open, save } from './projects.mjs'

async function exportColors(page, kind) {
  await button(page, 'Экспорт').click()
  await page.getByLabel('Что экспортировать').selectOption(kind)
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Сохранить PNG').click(),
  ])
  const bytes = readFileSync(await file.path())
  assert.equal(bytes.readUInt32BE(16), 3200)
  return page.evaluate(
    async ({ data, kind }) => {
      const png = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())
      const canvas = document.createElement('canvas')
      canvas.width = png.width
      canvas.height = png.height
      const g = canvas.getContext('2d')
      g.drawImage(png, 0, 0)
      png.close()
      return (
        kind === 'mood'
          ? [
              [131, 1804],
              [346, 1804],
            ]
          : [
              [133, 1911],
              [383, 1911],
            ]
      ).map(([x, y]) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3))
    },
    { data: bytes.toString('base64'), kind },
  )
}

export async function checkPalette(openDemo) {
  const page = await openDemo()
  const { doc, zip, file } = await save(page)
  doc.name = 'Акценты'
  const [i] = doc.instances
  for (const other of doc.instances.slice(1)) other.visible = false
  const item = doc.snapshots.find((s) => s.id === i.snapshotId).item
  const [base, trim] = item.zones
  base.defaultColor = '#223377'
  i.colors = { [trim.id]: '#33BBEE' }
  i.hsl.hue = 45
  // Split the front fills. The fabric is shared with the back; the trim is not.
  const { front, back, left, right } = item.views
  const [body] = front.parts
  const extra = structuredClone(body)
  extra.id = randomUUID()
  extra.name = 'Отделка'
  extra.art.fills = body.art.fills.filter((f) => f.zoneId === trim.id)
  front.parts.push(extra)
  const row = doc.rows.find((r) => r.instanceId === i.id && r.view === 'front')
  doc.rows.push({ ...row, partId: extra.id })
  for (const part of [body, back.parts[0]])
    part.art.fills = part.art.fills.filter((f) => f.zoneId === base.id)
  body.name = 'Ткань спереди'
  back.parts[0].name = 'Ткань сзади'
  left.parts[0].art.fills = []
  right.parts[0].art = { mode: 'flat', image: right.parts[0].art.line }
  zip.file('project.json', JSON.stringify(doc))
  await open(page, { ...file, buffer: await zip.generateAsync({ type: 'nodebuffer' }) })
  await button(page, doc.name).waitFor()
  await page.locator('.layerName').filter({ hasText: item.name }).click()
  await page.getByTitle('Показать детали и порядок').click()
  const toggle = (name) =>
    page
      .locator('.layer')
      .filter({ hasText: name })
      .getByTitle(/^(Скрыть|Показать)$/)
      .click()
  const colors = () =>
    page.locator('.palette .swatch').evaluateAll((buttons) => buttons.map((b) => b.title))
  assert.deepEqual(await colors(), ['#223377', '#33BBEE'])
  await toggle('Отделка')
  assert.deepEqual(await colors(), ['#223377'])
  assert.deepEqual(await exportColors(page, 'mood'), [
    [34, 51, 119],
    [26, 26, 32],
  ])
  assert.deepEqual(await exportColors(page, 'character'), [
    [34, 51, 119],
    [250, 249, 246],
  ])
  await toggle('Ткань спереди')
  assert.deepEqual(await colors(), ['#223377'])
  await toggle('Ткань сзади')
  assert.deepEqual(await colors(), []) // Flat and unfilled parts are still visible.
  await toggle('Отделка')
  assert.deepEqual(await colors(), ['#33BBEE'])
  const opacity = page.locator('.props input[type=range]').first()
  await opacity.press('Home')
  assert.deepEqual(await colors(), [])
  await opacity.press('End')
  assert.deepEqual(await colors(), ['#33BBEE'])
  await page.close()
  console.log('PASS', 'Палитра: видимые зоны по всем деталям, общий цвет, HSL, прозрачность, оба PNG')
}
