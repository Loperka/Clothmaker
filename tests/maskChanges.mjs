import assert from 'node:assert/strict'
import { button, open, save } from './projects.mjs'

const brushSize = (p) => p.locator('.props .slider').filter({ hasText: 'Кисть' }).locator('input')
const brush = (p, name) => button(p.locator('.props'), name).click()
const current = (doc) => doc.rows.find((row) => row.mask)?.mask
async function click(p, x, y) {
  const box = await p.locator('.paper').boundingBox()
  await p.mouse.click(box.x + x * box.width, box.y + y * box.height)
  await p.locator('.busy').waitFor({ state: 'hidden' })
}
async function clean(p) {
  assert.equal(await p.getByTitle('Отменить (Ctrl Z)').isDisabled(), true)
  assert.equal(await p.locator('.file strong').textContent(), 'Городской ритм')
}
async function jacket(p) {
  await button(p, 'Анфас').click()
  await p.locator('.layerName').filter({ hasText: 'Бомбер' }).click()
  await p.getByText('Маска перекрытия', { exact: true }).click()
}

export async function checkMaskChanges(openDemo, library) {
  const p = await openDemo()
  await jacket(p)
  await brush(p, 'Вернуть')
  await click(p, 0.5, 0.28)
  await clean(p)
  await brush(p, 'Скрыть')
  await click(p, 0.5, 0.95)
  await clean(p)
  assert.equal(current((await save(p)).doc), undefined)

  // A soft edge really changes on the second pass, even over an opaque centre.
  await click(p, 0.5, 0.28)
  const first = await save(p)
  const original = current(first.doc)
  assert.ok(original)
  await click(p, 0.5, 0.28)
  const second = current((await save(p)).doc)
  assert.ok(second)
  assert.notEqual(second.hash, original.hash)
  await p.keyboard.press('Control+z')
  await brush(p, 'Скрыть')
  await brushSize(p).press('Home')
  await click(p, 0.5, 0.28)
  assert.ok(await p.getByTitle('Повторить (Ctrl Y)').isEnabled(), 'Пустой мазок не обнуляет Redo')
  assert.deepEqual(current((await save(p)).doc), original)
  await p.close()

  const q = await openDemo()
  await open(q, first.file)
  await q.locator('.busy').waitFor({ state: 'hidden' })
  await jacket(q)
  await brush(q, 'Вернуть')
  await click(q, 0.5, 0.95)
  await clean(q)
  assert.deepEqual(current((await save(q)).doc), original)
  await brushSize(q).press('End')
  await click(q, 0.5, 0.28)
  const restored = await save(q)
  assert.equal(current(restored.doc), undefined)
  assert.equal(restored.zip.file('blobs/' + original.hash + '.png'), null)
  await q.keyboard.press('Control+z')
  await clean(q)
  assert.deepEqual(current((await save(q)).doc), original)
  // Removing the mark at the cursor must not delete a second, distant mark.
  await brush(q, 'Скрыть')
  await brushSize(q).press('Home')
  await click(q, 0.5, 0.39)
  await brush(q, 'Вернуть')
  await brushSize(q).press('End')
  await click(q, 0.5, 0.28)
  const other = current((await save(q)).doc)
  assert.ok(other)
  assert.notEqual(other.hash, original.hash)
  await click(q, 0.5, 0.39)
  assert.equal(current((await save(q)).doc), undefined)
  await q.close()

  // The synthetic 24×18 cuff is L-shaped. Its lower right corner is blank,
  // but a drag that starts there can still reach the painted part.
  const r = await openDemo()
  await r.setViewportSize({ width: 1430, height: 920 })
  await open(r, library)
  await button(r, 'Анфас').click()
  await button(r.locator('.cards'), 'front').click()
  await r.getByTitle('Натуральный размер').click()
  await r.getByText('Маска перекрытия', { exact: true }).click()
  await brush(r, 'Скрыть')
  await brushSize(r).press('Home')
  await click(r, 119 / 560, 467 / 1080)
  assert.equal(current((await save(r)).doc), undefined)
  const box = await r.locator('.paper').boundingBox()
  await r.mouse.move(box.x + 119, box.y + 467)
  await r.mouse.down()
  await r.mouse.move(box.x + 119, box.y + 457, { steps: 3 })
  await r.mouse.up()
  await r.locator('.busy').waitFor({ state: 'hidden' })
  assert.ok(current((await save(r)).doc))
  await r.close()
  console.log('PASS', 'Маски: пустой мазок, полупрозрачный край, очистка, история и перенос')
}
