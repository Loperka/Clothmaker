import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { button, isolated, open, save } from './projects.mjs'

const click = (p, label) => button(p, label).click()
const active = (p) => p.locator('select[data-outfit]')
const menu = 'Настроить образы'
const ask = 'Удалить образ…'
const cancel = 'Отмена'
const first = 'Ателье'
const middle = 'Лето «в городе»'
const last = 'Ярмарка'
const payload = ({ preview, savedAt, ...doc }) => doc

async function snapshot(p) {
  const result = await save(p)
  await p.locator('.busy').waitFor({ state: 'hidden' })
  return result
}

const focused = async (p, label) => {
  assert.ok(await button(p, label).evaluate((b) => b === document.activeElement), label)
}

// Include the title-bar close button. Skip disabled controls at the outfit limits.
async function cycle(p) {
  const dialog = p.getByRole('dialog')
  const controls = dialog.locator('button:enabled, input:enabled')
  const index = () => controls.evaluateAll((list) => list.indexOf(document.activeElement))
  const count = await controls.count()
  const start = await index()
  assert.ok(start >= 0)
  for (const step of [1, -1]) {
    for (let i = 1; i <= count; i++) {
      await p.keyboard.press(step > 0 ? 'Tab' : 'Shift+Tab')
      assert.equal(await index(), (start + step * i + count) % count)
    }
  }
}

// Two legal names can look identical in a native option. Even a third look
// literally named with the first suffix must not make the prompt ambiguous.
async function spaces(p) {
  const plain = 'Городской ритм'
  const double = 'Городской  ритм'
  const literal = plain + ' · 1'
  await click(p, menu)
  await click(p, 'Переименовать')
  await p.getByRole('dialog').getByLabel('Текущий образ').fill(plain)
  await click(p, 'Переименовать образ')
  const additions = [double, literal, 'Парк', 'Сад']
  for (const name of additions) {
    await click(p, menu)
    await p.getByLabel('Название копии образа').fill(name)
    await click(p, 'Создать ещё один образ')
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  const doc = (await snapshot(p)).doc
  const byId = new Map([doc.activeLook, ...doc.otherLooks].map((l) => [l.id, l.name]))
  assert.deepEqual([...byId.values()].sort(), [first, plain, ...additions].sort())
  const options = await active(p)
    .locator('option')
    .evaluateAll((list) => list.map((o) => ({ id: o.value, label: o.label })))
  const pair = options.filter((o) => [plain, double].includes(byId.get(o.id)))
  assert.deepEqual(
    pair.map((o) => o.label),
    [plain + ' · 2', plain + ' · 3'],
  )
  assert.equal(new Set(options.map((o) => o.label)).size, 6)
  const [a, b] = pair
  await active(p).selectOption(a.id)
  await click(p, menu)
  assert.ok(await button(p, 'Копировать').isDisabled())
  await cycle(p) // Six looks: no copy field to receive the opening focus.
  const dialog = p.getByRole('dialog')
  assert.equal(await dialog.getByLabel('Текущий образ').inputValue(), byId.get(a.id))
  await click(p, ask)
  await p.keyboard.press('Enter')
  await focused(p, ask)
  await p.keyboard.press('Enter')
  assert.deepEqual(await dialog.locator('bdi').allTextContents(), [byId.get(a.id), byId.get(b.id)])
  const text = (await dialog.innerText()).replace(/\s+/gu, ' ')
  assert.ok(text.includes('Удалить образ «' + a.label + '»?'))
  assert.ok(text.includes('Откроется образ «' + b.label + '».'))
  await click(p, 'Удалить образ')
  await focused(p, menu)
  const after = (await snapshot(p)).doc
  assert.deepEqual(after.activeLook, { id: b.id, name: byId.get(b.id) })
  assert.ok(!after.otherLooks.some((l) => l.id === a.id))
  await click(p, menu)
  assert.ok(await button(p, 'Копировать').isEnabled())
  await p.keyboard.press('Escape')
  await p.keyboard.press('Control+z')
  assert.equal(await active(p).inputValue(), a.id)
}

async function minimum(p) {
  await click(p, menu)
  assert.ok(await button(p, ask).isDisabled())
  await p.getByText('В проекте 2.2 должно остаться не меньше двух образов.').waitFor()
  await cycle(p)
  await p.keyboard.press('Escape')
  await focused(p, menu)
}

async function source(p) {
  await click(p, 'Персонаж')
  await p.getByLabel('Имя', { exact: true }).fill('Лина')
  await click(p, 'Эмоции')
  await click(p, 'Заполнить пустые места эскизами')
  await p.getByText('6 из 6 портретов').waitFor()
  await click(p, 'К гардеробу')
  const single = await snapshot(p)
  assert.equal(single.doc.formatVersion, '2.1')
  await click(p, 'Второй образ')
  assert.equal(await button(p, ask).count(), 0)
  await cycle(p)
  await p.getByLabel('Текущий образ').fill(first)
  await p.getByLabel('Название копии образа').fill(last)
  await Promise.all([p.waitForEvent('download'), click(p, 'Скачать копию 2.2')])
  await p.locator('.busy').waitFor({ state: 'hidden' })
  await cycle(p)
  await click(p, 'Копия скачана · открыть')
  await minimum(p)
  await click(p, menu)
  await p.getByLabel('Название копии образа').fill(middle)
  await click(p, 'Создать ещё один образ')
  await p.getByRole('dialog').waitFor({ state: 'hidden' })

  // Only the look to be removed uses this garment and this particular mask.
  await p.locator('.cardBody').filter({ hasText: 'Шарф' }).click()
  await click(p, 'Анфас')
  await p.locator('.layerName').filter({ hasText: 'Бомбер' }).click()
  await p.getByText('Маска перекрытия', { exact: true }).click()
  await click(p.locator('.props'), 'Скрыть')
  const box = await p.locator('.paper').boundingBox()
  await p.mouse.click(box.x + box.width / 2, box.y + box.height * 0.28)
  await p.locator('.busy').waitFor({ state: 'hidden' })
  const before = await snapshot(p)
  assert.ok(before.doc.rows.some((r) => r.mask))
  assert.equal(before.doc.activeLook.name, middle)
  assert.deepEqual(before.doc.character, single.doc.character)
  await p.close()
  return before
}

export async function checkRemoveLook(openDemo) {
  const before = await source(await openDemo())
  const { doc } = before
  const p = await openDemo()
  await p.setViewportSize({ width: 930, height: 600 })
  const downloads = []
  p.on('download', (d) => downloads.push(d))
  await open(p, before.file)
  await active(p).waitFor()
  const checkActive = async (id, count) => {
    assert.equal(await active(p).inputValue(), id)
    assert.equal(await active(p).locator('option').count(), count)
  }
  const prompt = async (from, to) => {
    await click(p, ask)
    const dialog = p.getByRole('dialog')
    assert.deepEqual(await dialog.locator('bdi').allTextContents(), [from, to])
    assert.ok(await button(dialog, cancel).evaluate((b) => b === document.activeElement))
  }
  const checkShared = async ({ doc: current, zip }) => {
    assert.equal(current.formatVersion, '2.2')
    assert.equal(current.projectId, doc.projectId)
    assert.deepEqual(current.character, doc.character)
    for (const ref of Object.values(doc.character.portraits)) {
      const file = 'blobs/' + ref.hash + (ref.mime === 'image/png' ? '.png' : '.webp')
      assert.ok(
        (await zip.file(file).async('nodebuffer')).equals(
          await before.zip.file(file).async('nodebuffer'),
        ),
      )
    }
  }
  const next = doc.otherLooks.find((look) => look.name === last)
  const remaining = doc.otherLooks.find((look) => look.name === first)
  const mask = 'blobs/' + doc.rows.find((row) => row.mask).mask.hash + '.png'
  await click(p, menu)
  await click(p, 'Переименовать')
  await p.getByRole('dialog').getByLabel('Текущий образ').fill('Несохранённое имя')
  await prompt(middle, last)
  await cycle(p)
  await p.keyboard.press('Enter') // safe default is cancel
  await focused(p, ask)
  await prompt(middle, last)
  await p.keyboard.press('Escape')
  await focused(p, menu)
  await p.keyboard.press('Enter')
  await prompt(middle, last)
  await p.mouse.click(15, 100) // backdrop
  await focused(p, menu)
  await click(p, menu)
  await cycle(p)
  await prompt(middle, last)
  await click(p, cancel)
  await focused(p, ask)
  await p.keyboard.press('Escape')
  await focused(p, menu)
  await checkActive(doc.activeLook.id, 3)
  assert.ok(await p.getByTitle('Отменить (Ctrl Z)').isDisabled())
  await click(p, menu)
  await prompt(middle, last)
  await click(p, 'Удалить образ')
  await focused(p, menu)
  await checkActive(next.id, 2)
  await minimum(p)
  assert.equal(downloads.length, 0)
  await p.keyboard.press('Control+z')
  await checkActive(doc.activeLook.id, 3)
  const restored = await snapshot(p)
  assert.deepEqual(payload(restored.doc), payload(doc))
  await checkShared(restored)
  assert.ok(
    (await restored.zip.file(mask).async('nodebuffer')).equals(
      await before.zip.file(mask).async('nodebuffer'),
    ),
  )
  await p.keyboard.press('Control+y')
  await checkActive(next.id, 2)
  assert.equal(downloads.length, 1)
  const after = await snapshot(p)
  await checkShared(after)
  assert.deepEqual(after.doc.otherLooks, [remaining])
  for (const key of ['instances', 'rows', 'snapshots']) assert.deepEqual(after.doc[key], next[key])
  assert.equal(after.zip.file(mask), null)

  // Removing the final entry wraps around; keep the restored mask in an inactive look.
  await p.keyboard.press('Control+z')
  await active(p).selectOption({ label: last })
  await click(p, menu)
  await prompt(last, first)
  await click(p, 'Удалить образ')
  await checkActive(remaining.id, 2)
  const wrapped = await snapshot(p)
  assert.equal(wrapped.doc.otherLooks[0].id, doc.activeLook.id)
  assert.deepEqual(wrapped.doc.otherLooks[0].rows, doc.rows)
  assert.ok(wrapped.zip.file(mask))
  await p.close()

  const fresh = await openDemo()
  await open(fresh, after.file)
  await active(fresh).waitFor()
  assert.equal(await active(fresh).inputValue(), next.id)
  await minimum(fresh)
  const reopened = await snapshot(fresh)
  assert.deepEqual(payload(reopened.doc), payload(after.doc))
  await checkShared(reopened)
  await spaces(fresh)
  await fresh.close()
  console.log(
    'PASS удаление образа: фокус, разные имена, 2–6, отмена, маска и портреты, Ctrl+Z/Y и перенос',
  )
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    await checkRemoveLook(() => isolated(browser, pathToFileURL('offline/index.html').href))
  } finally {
    await browser.close()
  }
}
