import assert from 'node:assert/strict'
import { button, open, save } from './projects.mjs'
import { checkMaskChanges } from './maskChanges.mjs'

// The creator produced a front-only and a right-only item in handOcclusion.mjs.
export async function checkInvisibleEdits(openDemo, file) {
  const p = await openDemo()
  await p.setViewportSize({ width: 1430, height: 920 })
  await open(p, file)
  await button(p, 'Спина').click()
  await button(p.locator('.cards'), 'front').click()
  const missing = p.getByText('В этом ракурсе нет рисунка', { exact: true })
  assert.equal(await missing.count(), 1, 'Нельзя редактировать анфас при открытой спине')
  assert.equal(await p.locator('.props').count(), 0)
  await p.keyboard.press('Shift+ArrowRight')
  const worn = (await save(p)).doc.instances.at(-1)
  assert.equal(worn.linked, true)
  assert.equal(worn.transforms.front.dx, 0)
  await p.keyboard.press('Control+z')
  assert.equal(await p.locator('.card.worn').count(), 4, 'Стрелка не создаёт лишний шаг отмены')

  await button(p.locator('.cards'), 'front').click()
  await button(p, 'Все виды').click()
  const x = p.locator('.props .field input').first()
  assert.equal(await p.locator('.props .subhead small').textContent(), 'Анфас')
  await p.keyboard.press('ArrowRight')
  assert.equal(await x.inputValue(), '1')
  await button(p, 'Спина').click()
  await p.keyboard.press('Control+z')
  assert.equal(await missing.count(), 1)
  await p.keyboard.press('Control+y')
  assert.equal(await missing.count(), 1)
  await button(p, 'Анфас').click()
  assert.equal(await x.inputValue(), '1')
  await p.close()

  const q = await openDemo()
  await q.setViewportSize({ width: 1430, height: 920 })
  await button(q, 'Спина').click()
  // The clipped front of the jacket would be here in full-sheet coordinates.
  const back = await q.locator('.paper').boundingBox()
  const edge = back.x - back.width / 2
  assert.ok(edge > (await q.locator('.stage').boundingBox()).x)
  await q.mouse.move(edge, back.y + back.height * 0.28)
  await q.mouse.down()
  await q.mouse.move(edge + 18, back.y + back.height * 0.28, { steps: 2 })
  await q.mouse.up()
  assert.equal(await q.locator('.props').count(), 0, 'Поля вокруг листа не выбирают соседний вид')

  await button(q, 'Анфас').click()
  await q.getByTitle('Показать детали и порядок').click()
  const jacket = q.locator('.layer').filter({ hasText: 'Бомбер' })
  await jacket.locator('.layerName').click()
  await jacket.getByTitle('Скрыть', { exact: true }).click()
  await q.getByText('Маска перекрытия', { exact: true }).click()
  await button(q.locator('.props'), 'Скрыть').click()
  const paper = await q.locator('.paper').boundingBox()
  const dab = async () => {
    await q.mouse.click(paper.x + paper.width / 2, paper.y + paper.height * 0.28)
    await q.locator('.busy').waitFor({ state: 'hidden' })
  }
  await dab()
  const hidden = (await save(q)).doc
  const bomber = hidden.instances[0]
  assert.equal(bomber.transforms.front.dx, 0)
  const front = (d) => d.rows.find((r) => r.instanceId === bomber.id && r.view === 'front')
  assert.equal(front(hidden).visible, false)
  assert.equal(front(hidden).mask, undefined, 'Скрытая строка не принимает мазок')
  await q.keyboard.press('Control+z')
  assert.equal(await jacket.getByTitle('Скрыть', { exact: true }).count(), 1)
  await button(q.locator('.props'), 'Скрыть').click()
  await dab()
  const visible = (await save(q)).doc
  assert.ok(front(visible).mask)
  assert.equal(visible.rows.filter((r) => r.mask).length, 1)
  await q.keyboard.press('Control+z')
  assert.equal(front((await save(q)).doc).mask, undefined)
  await q.close()
  console.log('PASS', 'Недоступный ракурс, поля листа и маска скрытой строки, один шаг отмены')
  await checkMaskChanges(openDemo, file)
}
