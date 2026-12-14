import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import JSZip from 'jszip'
import { button, isolated, open, save } from './projects.mjs'

// A second pack, deliberately sharing the first item id with the built-in
// jacket. Badge counts use pack id + version + item id, not just item id.
async function pack() {
  const zip = await JSZip.loadAsync(readFileSync('src/data/Kontur.CltMLib'))
  const lib = JSON.parse(await zip.file('manifest.json').async('text'))
  const [sample] = lib.items
  lib.name = 'Тестовый набор'
  lib.packId = randomUUID()
  lib.items = Array.from({ length: 241 }, (_, index) => ({
    ...sample,
    id: index ? randomUUID() : sample.id,
    name: 'Проба ' + String(index + 1).padStart(3, '0'),
    tags: [index % 2 ? 'Светлый' : 'Тёмный'],
    views: { front: sample.views.front },
  }))
  zip.file('manifest.json', JSON.stringify(lib))
  return {
    name: lib.name + '.CltMLib',
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
    mimeType: 'application/zip',
  }
}

// The last row has one item. Moving the window must not move focus,
// drop the keyboard's next stop, or leave stale thumbnail URLs.
async function checkWindow(p, cards, count, search) {
  const waitFrames = () =>
    p.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
          ),
        ),
    )
  const jump = async (fraction) => {
    await cards.evaluate((grid, f) => {
      grid.scrollTop = (grid.scrollHeight - grid.clientHeight) * f
    }, fraction)
    await waitFrames()
    const { mounted, visible } = await cards.evaluate((grid) => {
      const box = grid.getBoundingClientRect()
      const nodes = Array.from(grid.querySelectorAll('.card'))
      return {
        mounted: nodes.length,
        visible: nodes
          .filter((node) => {
            const rect = node.getBoundingClientRect()
            return rect.bottom > box.top && rect.top < box.bottom
          })
          .map((el) => Number(el.getAttribute('aria-posinset'))),
      }
    })
    assert.ok(mounted > 0 && mounted < 50)
    assert.ok(visible.length)
    assert.equal(visible.at(-1) - visible[0] + 1, visible.length)
    return visible
  }
  const position = (n) => cards.locator('[aria-posinset="' + n + '"]')
  const active = async (n, control) =>
    assert.ok(
      await position(n)
        .locator(control)
        .evaluate((el) => document.activeElement === el),
    )
  const middle = await jump(0.5)
  const n = middle[0] + 1
  await position(n).locator('.cardBody').focus()
  const end = await jump(1)
  assert.equal(end.at(-1), 255)
  await active(n, '.cardBody')
  await p.keyboard.press('Tab')
  await active(n, '.favorite')
  await p.keyboard.press('Tab')
  await active(n + 1, '.cardBody')
  await p.keyboard.press('Shift+Tab')
  await active(n, '.favorite')
  await jump(0.5)
  await p.setViewportSize({ width: 930, height: 600 })
  await waitFrames()
  await p.waitForFunction((wanted) => {
    const grid = document.querySelector('.cards')
    const item = grid.querySelector('[aria-posinset="' + wanted + '"]')
    const box = grid.getBoundingClientRect()
    return (
      item &&
      item.getBoundingClientRect().bottom >= box.top &&
      item.getBoundingClientRect().top <= box.bottom
    )
  }, n)
  await jump(1)
  const last = position(255)
  assert.equal(await last.getAttribute('aria-setsize'), '255')
  await p.waitForFunction(() => document.querySelector('.cards [aria-posinset="255"] img')?.naturalWidth)
  await last.locator('.cardBody').click()
  assert.ok(await last.evaluate((el) => el.classList.contains('chosen')))
  await search.fill('Проба 241')
  await count(1)
  assert.equal(await cards.locator('.cardBody').innerText(), 'Проба 241')
  await search.clear()
  await count(255)
  assert.equal(await cards.evaluate((el) => el.scrollTop), 0)
  assert.equal((await jump(0))[0], 1)
}

export async function checkWardrobe(openDemo) {
  const p = await openDemo()
  const cards = p.locator('.cards')
  const sample = cards.locator('.card').filter({ hasText: 'Проба 001' })
  const jacket = cards.locator('.card').filter({ hasText: 'Бомбер' })
  const search = p.getByPlaceholder('Найти вещь')
  const count = (n) => p.locator('.left .counter').getByText(String(n), { exact: true }).waitFor()

  await open(p, await pack())
  await count(255)
  assert.equal(await sample.locator('em').count(), 0)
  assert.equal(await jacket.locator('em').count(), 1)
  await button(cards, 'Проба 001').click()
  await button(cards, 'Проба 001').press('Enter')
  assert.equal(await sample.locator('em').innerText(), '×2')
  assert.equal(await jacket.locator('em').innerText(), '')
  assert.ok(await sample.evaluate((el) => el.classList.contains('chosen')))
  const two = (await save(p)).doc
  const top = two.rows.findLast((r) => r.instanceId === two.instances.at(-1).id)
  assert.ok(top)
  await button(cards, 'Проба 001').click({ button: 'right' })
  const one = (await save(p)).doc
  assert.deepEqual(
    one.instances,
    two.instances.filter((i) => i.id !== top.instanceId),
  )
  await p.keyboard.press('Control+z')
  assert.equal(await sample.locator('em').innerText(), '×2')
  await p.keyboard.press('Control+y')
  assert.equal(await sample.locator('em').innerText(), '')
  await sample.locator('.favorite').click()
  await p.getByTitle('Избранное', { exact: true }).click()
  await count(1)
  assert.equal(await cards.locator('.cardBody').innerText(), 'Проба 001')
  await p.getByTitle('Избранное', { exact: true }).click()
  await search.fill(' СВЕТЛЫЙ ')
  await count(120)
  await search.fill('неизвестный тег')
  await button(cards, 'Сбросить фильтры').click()
  await count(255)
  assert.equal(await search.inputValue(), '')
  const packs = p.locator('select[title="Библиотеки"]')
  await packs.selectOption({ label: 'Тестовый набор' })
  await count(241)
  await p.getByTitle('Фильтры').click()
  await p.locator('.filter select').selectOption({ label: 'Тёмный' })
  await count(121)
  const style = p.locator('.filter select')
  await search.fill('пустой результат')
  await count(0)
  assert.equal(await style.inputValue(), 'Тёмный')
  await search.clear()
  await count(121)
  await packs.selectOption({ index: 1 })
  assert.equal(await p.locator('.left .counter').innerText(), '14', 'Недоступный стиль прежнего пакета')
  assert.equal(await style.inputValue(), '')
  await packs.selectOption({ label: 'Тестовый набор' })
  await count(241)
  await style.selectOption({ label: 'Тёмный' })
  await count(121)
  await p.getByTitle('Сбросить', { exact: true }).first().click()
  await count(241)
  await packs.selectOption({ index: 0 })
  await count(255)
  await p.getByTitle('Фильтры').click()
  await checkWindow(p, cards, count, search)
  await p.close()
  console.log(
    'PASS',
    'Гардероб: раздельные счётчики, верхняя копия, отмена и повтор, избранное, фильтры, прокрутка и Tab',
  )
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    await checkWardrobe(() => isolated(browser, pathToFileURL('offline/index.html').href))
  } finally {
    await browser.close()
  }
}
