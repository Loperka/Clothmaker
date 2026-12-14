import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { button, open, save } from './projects.mjs'

async function checkViewer(p, a, b) {
  const opener = p.locator('.photos section img').first()
  await opener.click()
  await p.keyboard.press('Delete')
  assert.equal(await p.locator('.photos section').count(), 3, 'Delete edited the scene under a photo')
  const viewer = p.getByRole('dialog')
  assert.equal(await viewer.getAttribute('aria-label'), 'Референс: ' + a.name)
  await p.keyboard.press('ArrowRight')
  assert.equal(await viewer.getAttribute('aria-label'), 'Референс: ' + b.name)
  await p.keyboard.press('ArrowLeft')
  assert.equal(await viewer.getAttribute('aria-label'), 'Референс: ' + a.name)
  for (const key of ['Shift+Tab', 'Tab', 'Backspace', 'ArrowUp']) {
    await p.keyboard.press(key)
    assert.ok(await viewer.evaluate((el) => el.contains(document.activeElement)))
  }
  await p.keyboard.press('Escape')
  await viewer.waitFor({ state: 'hidden' })
  assert.ok(await opener.evaluate((el) => el.closest('button') === document.activeElement))
  assert.doesNotMatch(await p.getByTitle('Меню проекта').innerText(), /\*/)
  console.log('PASS', 'Просмотр референсов: фокус, стрелки и защита сцены от клавиш редактирования')
}

// Add one and two photos to different snapshots, reusing the portable demo's own PNGs.
export async function checkReferences(openDemo) {
  const p = await openDemo()
  const { doc, zip, file } = await save(p)
  doc.name = 'Образцы тканей'
  const [a, b, c] = doc.snapshots.map((s) => s.item)
  const photo = (image) => ({ id: randomUUID(), image, caption: '', material: '' })
  a.photos = [photo(a.thumb)]
  b.photos = [photo(b.thumb), photo(c.thumb)]
  zip.file('project.json', JSON.stringify(doc))
  await open(p, { ...file, buffer: await zip.generateAsync({ type: 'nodebuffer' }) })
  await button(p, doc.name).waitFor()

  const tab = button(p, /^Референсы/)
  const layer = (item) => p.locator('.layer').filter({ hasText: item.name })
  const check = async (count) => {
    assert.equal(await p.locator('.photos section').count(), count)
    assert.equal((await tab.innerText()).trim(), count ? 'Референсы ' + count : 'Референсы')
  }
  await layer(a).locator('.layerName').click()
  await tab.click()
  await check(3)
  await checkViewer(p, a, b)
  await button(p, 'Выбранная').click()
  await check(1)
  await p.keyboard.press('Escape')
  await check(0)
  await button(p, 'Все вещи').click()
  await check(3)

  await button(p, 'Слои').click()
  await layer(a).locator('.layerName').click()
  await p.getByTitle('Дублировать').click()
  assert.equal((await tab.innerText()).trim(), 'Референсы 3') // Same snapshot: no duplicate photos.
  await layer(b).locator('.layerName').click()
  const opacity = p.locator('.props input[type=range]').first()
  await opacity.press('Home')
  assert.equal((await tab.innerText()).trim(), 'Референсы 1')
  await opacity.press('End')
  await layer(b).getByTitle('Скрыть').click()
  await tab.click()
  await check(1)
  await button(p, 'Выбранная').click()
  await check(2) // Selected references remain available even for a hidden garment.
  await button(p, 'Слои').click()
  await layer(c).locator('.layerName').click()
  await tab.click()
  await check(1)
  await button(p, 'Выбранная').click()
  await check(0)
  await p.close()
  console.log('PASS', 'Референсы: счётчик совпадает с карточками, включая скрытый слой и пустой выбор')
}
