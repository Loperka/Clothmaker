import assert from 'node:assert/strict'
import { button, save } from './projects.mjs'
import { checkFocus } from './focus.mjs'

export async function checkMovement(openDemo) {
  await checkFocus(openDemo)
  const page = await openDemo()
  await page.waitForFunction(() => document.querySelector('.paper canvas').width === 1920)
  await button(page, 'Анфас').click()
  const paper = page.locator('.paper')
  const offset = async () => Number(await page.locator('.props .field input').first().inputValue())
  // Центр куртки в анфас. Измеряем сдвиг самого листа отдельно от X вещи.
  async function drag(dx, mouseButton = 'left') {
    const box = await paper.boundingBox()
    const x = box.x + box.width / 2
    const y = box.y + box.height * 0.28
    await page.mouse.move(x, y)
    await page.mouse.down({ button: mouseButton })
    await page.mouse.move(x + dx, y, { steps: 4 })
    await page.mouse.up({ button: mouseButton })
    return Math.round((await paper.boundingBox()).x - box.x)
  }

  await page.keyboard.down('Space')
  assert.equal(await drag(18), 18)
  const search = page.getByPlaceholder('Найти вещь')
  await search.click()
  await page.keyboard.up('Space')
  await page.locator('.stage.hand').waitFor({ state: 'hidden', timeout: 2000 })
  await search.press('Space')
  assert.equal(await search.inputValue(), ' ')
  await search.clear()
  await search.blur()
  assert.equal(await drag(-18, 'middle'), -18)
  assert.equal(await offset(), 0)
  assert.equal(await drag(16), 0)
  const linked = await offset()
  assert.ok(linked > 0)

  await button(page, 'Все ракурсы вещи').click()
  await button(page, 'Только этот ракурс').waitFor()
  await page.keyboard.down('Space')
  await button(page, 'Справка').click()
  await page.getByRole('dialog').waitFor()
  await page.keyboard.up('Space')
  await page.keyboard.press('Escape')
  assert.equal(await drag(12), 0)
  const local = await offset()
  assert.ok(local > linked)

  const { doc } = await save(page)
  const [jacket, ...others] = doc.instances
  assert.equal(jacket.linked, false)
  assert.equal(jacket.transforms.front.dx, local)
  for (const view of ['left', 'right', 'back']) assert.equal(jacket.transforms[view].dx, linked)
  for (const item of others) {
    for (const t of Object.values(item.transforms)) assert.equal(t.dx, 0)
  }
  // A local off-frame edit stays recoverable and leaves the other views alone.
  const x = page.locator('.props .field input').first()
  const warning = page.locator('.frameNotice')
  await x.fill('600')
  await x.press('Enter')
  await warning.waitFor({ timeout: 5000 })
  assert.match(await warning.innerText(), /За кадром: Анфас/)
  assert.equal(await offset(), 600)
  await button(page, 'Спина').click()
  assert.equal(await offset(), linked)
  await warning.waitFor({ state: 'hidden' })
  await button(page, 'Анфас').click()
  await warning.waitFor()
  await page.keyboard.press('Control+z')
  assert.equal(await offset(), local)
  await warning.waitFor({ state: 'hidden' })
  console.log('PASS', 'Выход за край: предупреждение по ракурсу, исходное X и возврат по Ctrl+Z')
  await page.close()
  console.log('PASS', 'Панорама, отпускание пробела в поле и окне, связанные и раздельные ракурсы')
}
