import assert from 'node:assert/strict'
import { button, open, save } from './projects.mjs'

// Hash the actual two canvases the artist sees, not another call to the renderer.
async function images(p) {
  await p.waitForFunction(() => document.querySelectorAll('.comparePaper canvas').length === 2)
  return p.locator('.comparePaper canvas').evaluateAll((canvases) =>
    Promise.all(
      canvases.map(async (c) => {
        const png = await new Promise((resolve) => c.toBlob(resolve))
        const bytes = await crypto.subtle.digest('SHA-256', await png.arrayBuffer())
        return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
      }),
    ),
  )
}

async function checkFit(modal) {
  const size = await modal.evaluate((root) => {
    const fit = [root, ...root.querySelectorAll('button, .compareChoice')].every(
      (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
    )
    const boxes = [...root.querySelectorAll('canvas')].map((c) => [
      c.width,
      c.height,
      c.clientWidth,
      c.clientHeight,
      c.getBoundingClientRect().top,
      getComputedStyle(c).objectFit,
      getComputedStyle(c.parentElement).backgroundColor,
    ])
    return { fit, boxes }
  })
  assert.ok(size.fit)
  assert.equal(size.boxes.length, 2)
  assert.deepEqual(size.boxes[0], size.boxes[1])
  assert.equal(size.boxes[0][5], 'contain')
}

// Reuse the two exported PNGs from the looks test. The inactive scene has a
// separate mask, colour, layer order and placement in an already saved file.
export async function checkCompareLooks(openDemo, file, exported) {
  const p = await openDemo()
  const trigger = button(p, 'Сравнить образы')
  assert.equal(await trigger.count(), 0)
  await p.setViewportSize({ width: 930, height: 600 })
  const openWithSpace = async (label, title) => {
    const opener = button(p, label)
    await opener.focus()
    await p.keyboard.down('Space')
    assert.equal(await p.locator('.stage.hand').count(), 0)
    await p.keyboard.up('Space')
    const dialog = p.getByRole('dialog', { name: title })
    await dialog.waitFor()
    await p.keyboard.press('Escape')
    await dialog.waitFor({ state: 'hidden' })
    assert.ok(await opener.evaluate((el) => document.activeElement === el))
  }
  await openWithSpace('Второй образ', 'Образы персонажа')
  await open(p, file)
  await trigger.waitFor()
  await openWithSpace('Настроить образы', 'Образы персонажа')
  await openWithSpace('Сравнить образы', 'Сравнить образы')
  const active = p.locator('select[data-outfit]')
  const modal = p.getByRole('dialog', { name: 'Сравнить образы' })
  const left = modal.getByRole('combobox', { name: 'Образ слева' })
  const right = modal.getByRole('combobox', { name: 'Образ справа' })
  const focused = (el) => el.evaluate((e) => e === document.activeElement)
  const wait = () => p.locator('.busy').waitFor({ state: 'hidden' })
  await wait()
  // Only savedAt depends on the wall clock. Compare the entire JSON byte
  // stream and every archive entry, including inactive assets and portraits.
  await p.clock.setFixedTime(new Date('2026-03-16T12:00:00Z'))
  const before = await save(p)
  await wait()
  const a = before.doc.activeLook.id,
    b = before.doc.otherLooks[0].id
  await p.locator('.layer .layerName').first().click()
  const garment = await p.locator('.card.chosen').innerText()
  const downloads = []
  p.on('download', (d) => downloads.push(d.suggestedFilename()))
  await trigger.press('Enter')
  await modal.waitFor()
  assert.ok(await focused(left))
  const front = await images(p)
  assert.notEqual(front[0], front[1])
  assert.deepEqual([await left.inputValue(), await right.inputValue()], [a, b])
  await checkFit(modal)
  await p.keyboard.press('Tab')
  assert.ok(await focused(right))
  await p.keyboard.press('Tab')
  assert.ok(await focused(button(modal, 'Анфас')))
  await p.keyboard.press('Shift+Tab')
  assert.ok(await focused(right))
  await right.press(await right.evaluate((s) => (s.selectedIndex ? 'Home' : 'End')))
  assert.deepEqual([await left.inputValue(), await right.inputValue()], [b, a])
  assert.deepEqual(await images(p), front.toReversed())
  for (const name of ['Профиль ←', 'Профиль →', 'Спина', 'Все ракурсы']) {
    await button(modal, name).press('Enter')
    const pair = await images(p)
    await checkFit(modal)
    if (name === 'Все ракурсы') assert.deepEqual(pair, exported.toReversed())
  }
  await button(modal, 'Силуэт').press('Space')
  await images(p)
  assert.ok(
    await modal.locator('canvas').evaluateAll((cs) =>
      cs.every((c) => {
        const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
        let visible = false
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] || pixels[i + 1] || pixels[i + 2]) return false
          if (pixels[i + 3]) visible = true
        }
        return visible
      }),
    ),
  )
  for (const key of ['Control+s', 'Control+z', 'Delete', 'Escape']) await p.keyboard.press(key)
  await modal.waitFor({ state: 'hidden' })
  assert.ok(await focused(trigger))
  assert.equal(await active.inputValue(), a)
  assert.equal(await p.locator('.card.chosen').innerText(), garment)
  assert.ok(await p.getByTitle('Отменить (Ctrl Z)').isDisabled())
  assert.equal(await p.getByTitle('Меню проекта').innerText(), before.doc.name)
  await trigger.click()
  await modal.waitFor()
  await p.mouse.click(6, 6)
  await modal.waitFor({ state: 'hidden' })
  assert.ok(await focused(trigger))
  await p.keyboard.press('Tab')
  assert.ok(await focused(p.getByTitle('Избранное', { exact: true })))
  await p.keyboard.press('Shift+Tab')
  assert.ok(await focused(trigger))
  assert.deepEqual(downloads, [])
  const after = await save(p)
  await wait()
  assert.deepEqual(Object.keys(after.zip.files), Object.keys(before.zip.files))
  for (const key of Object.keys(before.zip.files)) {
    const entry = (archive) => archive.zip.file(key).async('nodebuffer')
    assert.ok((await entry(after)).equals(await entry(before)), key)
  }

  // A third, unsaved copy must not be activated, cleared or acknowledged by
  // viewing the other two. One undo should go directly back to the original.
  await button(p, 'Настроить образы').click()
  const name = 'Щ'.repeat(36)
  await p.getByLabel('Название копии образа').fill(name)
  await button(p, 'Создать ещё один образ').click()
  await wait()
  const third = await active.inputValue()
  assert.ok(![a, b].includes(third))
  await save(p)
  await button(p, 'Файл скачан').waitFor()
  await trigger.click()
  await images(p)
  assert.equal(await modal.locator('.compareChoice span').first().innerText(), name)
  await checkFit(modal)
  await p.setViewportSize({ width: 1430, height: 920 })
  await left.selectOption(b)
  await right.selectOption(a)
  assert.deepEqual(await images(p), front.toReversed())
  await checkFit(modal)
  await button(modal, 'Закрыть').click()
  assert.ok(await focused(trigger))
  assert.equal(await active.inputValue(), third)
  assert.ok(await button(p, 'Файл скачан').isVisible())
  await p.keyboard.press('Control+z')
  assert.equal(await active.inputValue(), a)
  assert.equal(await active.locator('option').count(), 2)
  // The comparison must reopen on the remaining looks after deletion.
  await p.keyboard.press('Control+y')
  await button(p, 'Настроить образы').click()
  await button(p, 'Удалить образ…').click()
  await button(p, 'Удалить образ').click()
  await trigger.click()
  await images(p)
  for (const select of [left, right]) {
    const ids = await select.locator('option').evaluateAll((list) => list.map((o) => o.value))
    assert.deepEqual(ids.toSorted(), [a, b].toSorted())
  }
  await p.keyboard.press('Escape')
  await p.keyboard.press('Control+z')
  assert.equal(await active.inputValue(), third)
  await p.keyboard.press('Control+z')
  assert.equal(await active.inputValue(), a)

  // A native option renders one space and two spaces alike. Differentiate
  // the choices only in this dialog, without renaming either stored outfit.
  const rename = async (label) => {
    await button(p, 'Настроить образы').click()
    const editor = p.getByRole('dialog', { name: 'Образы персонажа' })
    await button(editor, 'Переименовать').click()
    await editor.getByLabel('Текущий образ').fill(label)
    await button(editor, 'Переименовать образ').click()
  }
  await rename('Городской  ритм')
  await active.selectOption(b)
  await rename('Городской ритм')
  await trigger.click()
  await modal.waitFor()
  const labels = ['Городской ритм · 1', 'Городской ритм · 2']
  for (const select of [left, right, active]) {
    assert.deepEqual(await select.locator('option').allTextContents(), labels)
  }
  const visible = () => modal.locator('.compareChoice span').allTextContents()
  const firstPair = await visible()
  assert.deepEqual(firstPair.toSorted(), labels)
  await left.selectOption(a)
  assert.deepEqual(await visible(), firstPair.toReversed())
  await p.keyboard.press('Escape')
  const saved = await save(p)
  assert.deepEqual(
    [saved.doc.activeLook.name, saved.doc.otherLooks[0].name],
    ['Городской ритм', 'Городской  ритм'],
  )

  await p.close()
  console.log('PASS сравнение: оба PNG, клавиатура, силуэт, три образа, история и все байты проекта')
}
