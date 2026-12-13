import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { button, open, pick, save } from './projects.mjs'

const fill = 'Заполнить пустые места эскизами'
const click = (p, name) => button(p, name).click()
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const path = (ref) => 'blobs/' + ref.hash + '.png'

async function portraits(p) {
  await click(p, 'Персонаж')
  await click(p, 'Эмоции')
}

async function sheet(p) {
  await click(p, 'Лист персонажа')
  const [file] = await Promise.all([p.waitForEvent('download'), click(p, 'Сохранить PNG')])
  return readFileSync(await file.path())
}

export async function checkEmotions(openDemo) {
  const page = await openDemo()
  await page.setViewportSize({ width: 930, height: 660 })
  await page.getByTitle('Меню проекта').click()
  await click(page, 'Переименовать')
  await page.getByRole('dialog').getByRole('textbox').fill('Мимика')
  await click(page, 'Готово')
  await portraits(page)
  assert.equal(await page.getByRole('button', { name: /^Загрузить / }).count(), 6)
  const chart = page.getByRole('table', { name: 'Эскизы мимики' })
  const diagram = await chart.evaluate((table) => ({
    cells: [...table.querySelectorAll('tbody tr')].map((row) => row.querySelectorAll('canvas').length),
    drawings: new Set([...table.querySelectorAll('canvas')].map((c) => c.toDataURL())).size,
    fits: [...table.querySelectorAll('button')].every((b) => b.scrollWidth <= b.clientWidth),
  }))
  assert.deepEqual(diagram, { cells: [1, 3, 3, 3, 3, 3], drawings: 16, fits: true })
  await click(page, fill)
  await page.getByText('6 из 6 портретов').waitFor()
  assert.ok(await button(page, fill).isDisabled())
  const png = await sheet(page)
  // Сравниваем именно черты лица на экспортированном листе, без подписей и контуров головы.
  const differences = await page.evaluate(async (data) => {
    const pic = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())
    const c = document.createElement('canvas')
    c.width = c.height = 190
    const g = c.getContext('2d', { willReadFrequently: true })
    const masks = Array.from({ length: 6 }, (_, i) => {
      g.drawImage(pic, 245 + i * 504, pic.height - 486, 190, 190, 0, 0, 190, 190)
      const rgba = g.getImageData(0, 0, 190, 190).data
      return Array.from({ length: 190 * 190 }, (_, k) => rgba[k * 4] < 100)
    })
    pic.close()
    return masks.flatMap((m, i) => [
      m.filter(Boolean).length,
      ...masks.slice(0, i).map((other) => m.filter((bit, k) => bit !== other[k]).length),
    ])
  }, png.toString('base64'))
  assert.ok(Math.min(...differences) > 900, 'На листе пропал эскиз или повторилось выражение лица')
  const saved = await save(page)
  const refs = saved.doc.character.portraits
  assert.equal(saved.doc.formatVersion, '2.1')
  assert.equal(new Set(Object.values(refs).map((r) => r.hash)).size, 6)
  for (const ref of Object.values(refs)) {
    assert.equal(ref.mime, 'image/png')
    assert.equal(digest(await saved.zip.file(path(ref)).async('nodebuffer')), ref.hash)
  }
  await page.keyboard.press('Control+z')
  await portraits(page)
  await page.getByText('0 из 6 портретов').waitFor()

  // Пустой слот заполняется с клавиатуры. Занятый требует явной замены.
  await button(page, 'Эскиз: Улыбка').press('Enter')
  await page.getByText('1 из 6 портретов').waitFor()
  await click(page, 'К гардеробу')
  const low = (await save(page)).doc.character.portraits
  assert.deepEqual(Object.keys(low), ['joy'])
  await portraits(page)
  const prompts = []
  page.once('dialog', (d) => {
    prompts.push(d.message())
    return d.accept()
  })
  await click(page, 'Эскиз: Восторг')
  await click(page, 'К гардеробу')
  const high = (await save(page)).doc.character.portraits
  assert.deepEqual(Object.keys(high), ['joy'])
  assert.deepEqual(prompts, ['Заменить портрет «Радость» эскизом «Восторг»?'])
  assert.equal(new Set([low.joy.hash, refs.joy.hash, high.joy.hash]).size, 3)
  await page.close()

  const fresh = await openDemo()
  await open(fresh, saved.file)
  await button(fresh, 'Мимика').waitFor()
  await portraits(fresh)
  assert.ok(png.equals(await sheet(fresh)), 'Эскизы изменились при переносе проекта')
  await portraits(fresh)
  // Даже высокий рисунок не должен растягивать строку таблицы.
  const data = await fresh.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 5
    c.height = 1600
    c.getContext('2d').fillRect(0, 0, c.width, c.height)
    return c.toDataURL().split(',')[1]
  })
  const file = Buffer.from(data, 'base64')
  await pick(fresh, 'Заменить Радость', { name: 'Своя.png', mimeType: 'image/png', buffer: file })
  await fresh.waitForFunction(
    () => document.querySelector('.portraitTile img[alt="Радость"]').naturalHeight === 1600,
  )
  assert.ok(
    await fresh
      .locator('.portraitTile')
      .evaluateAll((rows) => rows.every((r) => r.clientHeight === rows[0].clientHeight)),
  )
  fresh.once('dialog', (d) => {
    prompts.push(d.message())
    return d.dismiss()
  })
  await click(fresh, 'Эскиз: Улыбка')
  assert.equal(prompts.at(-1), 'Заменить портрет «Радость» эскизом «Улыбка»?')
  await click(fresh, 'Удалить Грусть')
  await button(fresh, 'Загрузить Грусть').waitFor()
  await click(fresh, fill)
  await fresh.getByText('6 из 6 портретов').waitFor()
  await click(fresh, 'К гардеробу')
  const { doc, zip } = await save(fresh)
  const joy = { hash: digest(file), mime: 'image/png' }
  assert.deepEqual(doc.character.portraits, { ...refs, joy })
  assert.ok(file.equals(await zip.file(path(joy)).async('nodebuffer')))
  assert.equal(zip.file(path(refs.joy)), null)
  await fresh.close()
  console.log(
    'PASS эскизы: 16 вариантов, сила эмоций, отмена, перенос, PNG и сохранность своего рисунка',
  )
}
