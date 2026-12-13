import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { button, isolated, pick, save, open } from './projects.mjs'

const slots = {
  neutral: 'Нейтральное',
  joy: 'Радость',
  anger: 'Злость',
  sadness: 'Грусть',
  fear: 'Страх',
  surprise: 'Удивление',
}
const field = (page, name) => page.getByLabel(name, { exact: true })
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
const click = (page, name) => button(page, name).click()
async function portrait(page, i) {
  const mimeType = i === 3 ? 'image/jpeg' : i === 4 ? 'image/webp' : 'image/png'
  const data = await page.evaluate(
    ([n, mime]) => {
      const c = document.createElement('canvas')
      c.width = 80
      c.height = 90
      const g = c.getContext('2d')
      g.fillStyle = 'rgb(' + (30 + n * 35) + ',90,160)'
      g.fillRect(0, 0, 80, 90)
      return c.toDataURL(mime)
    },
    [i, mimeType],
  )
  return {
    name: 'Портрет.' + mimeType.split('/')[1],
    mimeType,
    buffer: Buffer.from(data.split(',')[1], 'base64'),
  }
}

async function exportSheet(page) {
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'Сохранить PNG')])
  const bytes = readFileSync(await download.path())
  assert.equal(bytes.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(bytes.readUInt32BE(16), 3200)
  return bytes
}

async function checkBaseSwitch(openDemo) {
  const page = await openDemo()
  await page.getByTitle('Меню проекта').click()
  await click(page, /Новый проект/)
  await click(page, 'Персонаж')
  await field(page, 'Имя').fill('Без костюма')
  await click(page, 'К гардеробу')
  const before = await save(page)
  assert.equal(before.doc.instances.length, 0)
  await page.getByTitle('Меню проекта').click()
  await click(page.getByRole('banner'), 'Манекен')
  await pick(page, 'Загрузить свой рисунок', 'artist/Forma-01.png')
  let approve = false,
    prompts = 0
  page.on('dialog', (d) => {
    if (!d.message().startsWith('Сменить манекен')) return d.accept()
    prompts++
    return approve ? d.accept() : d.dismiss()
  })
  await click(page, 'Применить базу')
  await page.locator('.busy').waitFor({ state: 'hidden' })
  assert.equal(prompts, 1)
  await page.getByTitle('Закрыть', { exact: true }).click()
  const canceled = await save(page)
  assert.deepEqual(canceled.doc.character, before.doc.character)
  assert.equal(canceled.doc.base.baseId, before.doc.base.baseId)
  approve = true
  await page.getByTitle('Меню проекта').click()
  await click(page.getByRole('banner'), 'Манекен')
  await pick(page, 'Загрузить свой рисунок', 'artist/Forma-01.png')
  await click(page, 'Применить базу')
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const changed = await save(page)
  assert.deepEqual(changed.doc.character, before.doc.character)
  assert.notEqual(changed.doc.base.baseId, before.doc.base.baseId)
  await page.close()
}

export async function checkCharacter(openDemo, browser, url) {
  const page = await openDemo()
  await page.getByTitle('Меню проекта').click()
  await click(page, 'Переименовать')
  await page.getByRole('dialog').getByRole('textbox').fill('Карточка')
  await click(page, 'Готово')
  await click(page, 'Персонаж')
  await field(page, 'Поиск в справочнике').fill('артем')
  await click(page, 'Артём')
  assert.equal(await field(page, 'Имя').inputValue(), 'Артём')
  await field(page, 'Поиск в справочнике').clear()
  await field(page, 'Где встречается').selectOption('Япония')
  await click(page, '花')
  await field(page, 'Тип имени').selectOption('familyName')
  await click(page, '田中')
  const texts = {
    'О персонаже': 'Первая строка\nВторая строка',
    Внешность: 'Шрам на щеке',
    'Черты характера': 'Любопытство',
    'Чего хочет': 'Вернуть ключ',
    'Чего боится': 'Темноты',
    'Под давлением': 'Шутит',
    'Внутреннее противоречие': 'Ищет тишину в толпе',
  }
  await field(page, 'О персонаже').fill(texts['О персонаже'])
  await click(page, 'Внешность')
  assert.equal(await field(page, 'Внешность').inputValue(), '')
  await field(page, 'Внешность').fill(texts['Внешность'])
  await click(page, 'Характер')
  for (const [label, value] of Object.entries(texts).slice(2)) {
    assert.equal(await field(page, label).inputValue(), '')
    await field(page, label).fill(value)
  }
  await click(page, 'Эмоции')
  const files = []
  for (const [i, name] of Object.values(slots).entries()) {
    const file = i === 5 ? files[0] : await portrait(page, i)
    files.push(file)
    await pick(page, 'Загрузить ' + name, file)
    await button(page, 'Заменить ' + name).waitFor()
  }
  await click(page, 'К гардеробу')
  const { doc, zip, file } = await save(page)
  assert.deepEqual([doc.character.firstName, doc.character.familyName], ['花', '田中'])
  assert.deepEqual(
    ['notes', 'appearance', 'traits', 'motivation', 'fear', 'stress', 'contradiction'].map(
      (k) => doc.character[k],
    ),
    Object.values(texts),
  )
  const portraits = doc.character.portraits
  assert.equal(Object.keys(portraits).length, 6)
  assert.equal(new Set(Object.values(portraits).map((r) => r.hash)).size, 5)
  for (const [i, slot] of Object.keys(slots).entries()) {
    const ref = portraits[slot]
    assert.equal(ref.mime, i === 4 ? 'image/webp' : 'image/png')
    const resource = 'blobs/' + ref.hash + (i === 4 ? '.webp' : '.png')
    const bytes = await zip.file(resource).async('nodebuffer')
    assert.equal(hash(bytes), ref.hash)
    if (i !== 3) assert.ok(bytes.equals(files[i].buffer))
  }
  await page.getByTitle('Меню проекта').click()
  await click(page, 'Резервные копии')
  await page
    .getByText(/6 портретов/)
    .first()
    .waitFor()
  await button(page, 'Восстановить').first().waitFor()
  await page.reload()
  await button(page, 'Восстановить').first().click()
  await button(page, 'Карточка *').waitFor()
  assert.deepEqual((await save(page)).doc.character, doc.character)
  await page.close()

  const fresh = await openDemo()
  await open(fresh, file)
  await button(fresh, 'Карточка').waitFor()
  const reopened = await save(fresh)
  assert.deepEqual(reopened.doc.character, doc.character)
  for (const ref of Object.values(portraits)) {
    const key = 'blobs/' + ref.hash + (ref.mime === 'image/png' ? '.png' : '.webp')
    assert.ok(
      (await zip.file(key).async('nodebuffer')).equals(await reopened.zip.file(key).async('nodebuffer')),
    )
  }
  await click(fresh, 'Персонаж')
  await click(fresh, 'Эмоции')
  await fresh.waitForFunction(
    () =>
      document.querySelectorAll('.portraitTile img').length === 6 &&
      [...document.querySelectorAll('.portraitTile img')].every((img) => img.naturalWidth === 80),
  )
  await click(fresh, 'Лист персонажа')
  const original = await exportSheet(fresh)
  const samples = await fresh.evaluate(async (data) => {
    const png = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())
    const canvas = document.createElement('canvas')
    canvas.width = png.width
    canvas.height = png.height
    const g = canvas.getContext('2d')
    g.drawImage(png, 0, 0)
    png.close()
    return Array.from(
      { length: 6 },
      (_, i) => g.getImageData(340 + i * 504, canvas.height - 380, 1, 1).data[0],
    )
  }, original.toString('base64'))
  for (const [i, red] of samples.entries())
    assert.ok(Math.abs(red - (30 + (i % 5) * 35)) < 5, 'Портрет на листе не соответствует слоту ' + i)
  await click(fresh, 'Анфас')
  await fresh.keyboard.press('h')
  await fresh.keyboard.press('s')
  await click(fresh, 'Экспорт')
  await field(fresh, 'Что экспортировать').selectOption('character')
  assert.ok(original.equals(await exportSheet(fresh)), 'Камера изменила лист')
  await click(fresh, 'Персонаж')
  await click(fresh, 'Эмоции')
  await pick(fresh, 'Заменить Радость', files[0])
  await fresh.locator('.busy').waitFor({ state: 'hidden' })
  await click(fresh, 'К гардеробу')
  const changed = await save(fresh)
  assert.deepEqual(changed.doc.character.portraits, { ...portraits, joy: portraits.neutral })
  await click(fresh, 'Персонаж')
  await click(fresh, 'Лист персонажа')
  for (const label of ['Имя или название', 'Портреты', 'Заметки и характер', 'Палитра'])
    await field(fresh, label).uncheck()
  const compact = await exportSheet(fresh)
  assert.ok(compact.readUInt32BE(20) < original.readUInt32BE(20))
  await fresh.close()

  const missing = await isolated(browser, url)
  zip.remove('blobs/' + portraits.joy.hash + '.png')
  await open(missing, { ...file, buffer: await zip.generateAsync({ type: 'nodebuffer' }) })
  await missing.getByText(/Повреждён или отсутствует ресурс/).waitFor()
  await button(missing, 'Городской ритм').waitFor()
  await missing.close()
  await checkBaseSwitch(openDemo)
  console.log(
    'PASS',
    'Карточка, 6 портретов, 5 ресурсов, восстановление и перенос, замена, PNG, пропуск ресурса и смена базы',
  )
}
