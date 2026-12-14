import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { button, open, pick, save } from './projects.mjs'

// A real, valid pair with the same geometry but a different artist's base ID.
// Use the original geometry and assets, never bypass the archive validator.
async function fixture(name, entry, change) {
  const zip = await JSZip.loadAsync(readFileSync('src/data/' + name))
  const data = JSON.parse(await zip.file(entry).async('text'))
  change(data)
  zip.file(entry, JSON.stringify(data))
  const buffer = await zip.generateAsync({ type: 'nodebuffer' })
  return { name, buffer, mimeType: 'application/zip' }
}

async function keys(page) {
  return page.evaluate(async () => {
    const read = (req) =>
      new Promise((ok, no) => {
        req.onsuccess = () => ok(req.result)
        req.onerror = () => no(req.error)
      })
    const db = await read(indexedDB.open('ClothmakerStudio'))
    const all = await read(db.transaction('objects').objectStore('objects').getAllKeys())
    db.close()
    return all
  })
}

export async function checkLibraryBase(openDemo) {
  const baseId = randomUUID()
  let layoutHash
  const base = await fixture('Forma.CltMBase', 'base.json', (b) => {
    b.name = 'Ростовой эскиз'
    b.baseId = baseId
    layoutHash = b.layoutHash
  })
  const pack = await fixture('Kontur.CltMLib', 'manifest.json', (lib) => {
    lib.packId = randomUUID()
    lib.baseId = baseId
    lib.layoutHash = layoutHash
    lib.items = [lib.items[0]]
    lib.items[0].name = 'Свой эскиз'
  })
  const page = await openDemo()
  const filter = page.locator('select[title="Библиотеки"]')
  const [original] = await filter.selectOption({ index: 1 })
  assert.ok(original)
  const modal = page.getByRole('dialog', { name: 'Нужен другой манекен' })
  const action = button(modal, 'Установить и начать новый проект')
  const before = await keys(page)
  await open(page, pack)
  await modal.or(page.locator('.toast')).first().waitFor()
  assert.equal(await modal.count(), 1, 'Нельзя тихо установить библиотеку для другого манекена')
  assert.ok((await modal.innerText()).includes(baseId))
  assert.ok(await action.isDisabled())
  await pick(page, 'Выбрать .CltMBase', 'src/data/Forma.CltMBase')
  await modal.getByRole('alert').waitFor()
  assert.ok(await action.isDisabled())
  await pick(page, 'Выбрать .CltMBase', base)
  await modal.getByText(/Для нового проекта: Ростовой эскиз/).waitFor()
  assert.deepEqual(await keys(page), before)
  await page.keyboard.press('Escape')
  await modal.waitFor({ state: 'hidden' })
  await button(page, 'Городской ритм').waitFor()
  assert.equal(await filter.inputValue(), original, 'Отмена не должна сбрасывать выбор библиотеки')
  assert.deepEqual(await keys(page), before)

  await page.getByTitle('Меню проекта').click()
  await button(page, 'Переименовать').click()
  await page.getByRole('dialog').getByRole('textbox').fill('До смены')
  await button(page, 'Готово').click()
  await open(page, pack)
  await pick(page, 'Выбрать .CltMBase', base)
  await modal.getByText(/Для нового проекта: Ростовой эскиз/).waitFor()
  assert.ok(await action.isDisabled())
  const [copy] = await Promise.all([
    page.waitForEvent('download'),
    button(modal, 'Сохранить как…').click(),
  ])
  assert.equal(copy.suggestedFilename(), 'До смены.CltMProj')
  await button(modal, 'Файл скачан').waitFor()
  assert.ok(await action.isDisabled())
  // A download toast used to hide Cancel until the timeout on short screens.
  const cancel = button(modal, 'Отмена')
  for (const height of [600, 540]) {
    await page.setViewportSize({ width: 930, height })
    assert.ok(await page.locator('.toast').isVisible())
    assert.ok(
      await cancel.evaluate((el) => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [height / 2, height - 2].every((dy) =>
          el.contains(document.elementFromPoint(x + width / 2, y + dy)),
        )
      }),
      'Сообщение перекрыло «Отмена» при высоте ' + height,
    )
  }
  await button(modal, 'Сохранить как…').focus()
  await page.keyboard.press('Tab')
  assert.ok(await cancel.evaluate((el) => el === document.activeElement))
  await cancel.click()
  await button(page, 'До смены *').waitFor()
  assert.ok(!(await keys(page)).some((key) => key.startsWith('meta-pack-')))
  await page.keyboard.press('Control+z')
  await button(page, 'Городской ритм').waitFor()
  await page.keyboard.press('Control+y')
  await button(page, 'До смены *').waitFor()

  await open(page, pack)
  await pick(page, 'Выбрать .CltMBase', base)
  await modal.getByText(/Для нового проекта: Ростовой эскиз/).waitFor()
  await button(modal, 'Файл скачан').click()
  await action.click()
  await button(page, 'Новый проект').waitFor()
  assert.equal(await filter.inputValue(), '')
  assert.equal(await page.locator('.left .counter').innerText(), '1', 'Скрытый фильтр прежней базы')
  await page.locator('.cardBody').filter({ hasText: 'Свой эскиз' }).click()
  const { doc } = await save(page)
  assert.equal(doc.base.baseId, baseId)
  assert.equal(doc.instances.length, 1)

  // Switching back must not silently restore the stale selection.
  await button(page, 'Файл скачан').click()
  await open(page, {
    name: copy.suggestedFilename(),
    buffer: readFileSync(await copy.path()),
    mimeType: 'application/zip',
  })
  await button(page, 'До смены').waitFor()
  assert.equal(await filter.inputValue(), '')
  assert.equal(await page.locator('.left .counter').innerText(), '14')
  await page.close()
  console.log('PASS', 'Чужая библиотека: отмена без записи, сохранение, новый проект и примерка')
}
