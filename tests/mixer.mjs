import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { button, open, pick, save } from './projects.mjs'

const click = (p, name) => button(p, name).click()
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const path = (ref) => 'blobs/' + ref.hash + '.png'

async function start(p) {
  await click(p, 'Персонаж')
  await click(p, 'Эмоции')
}

// У улыбки три непересекающиеся полосы: брови, глаза и рот.
async function changed(p) {
  return p.locator('.mixCompare canvas').evaluateAll(([before, after]) =>
    [
      [40, 68],
      [68, 96],
      [96, 140],
    ].map(([top, bottom]) => {
      const strip = (c) => {
        const k = c.height / 192
        return c.getContext('2d').getImageData(0, top * k, c.width, (bottom - top) * k).data
      }
      const a = strip(before),
        b = strip(after)
      return a.some((x, i) => x !== b[i])
    }),
  )
}

export async function checkMixer(openDemo) {
  const p = await openDemo()
  await p.setViewportSize({ width: 930, height: 660 })
  await p.getByTitle('Меню проекта').click()
  await click(p, 'Переименовать')
  await p.getByRole('dialog').getByRole('textbox').fill('Тихая улыбка')
  await click(p, 'Готово')
  await start(p)
  await click(p, 'Эскиз: Покой')
  await p.getByText('1 из 6 портретов').waitFor()
  await pick(p, 'Загрузить Радость', 'artist/Forma-01.png')
  await p.getByText('2 из 6 портретов').waitFor()
  await click(p, 'К гардеробу')
  const original = (await save(p)).doc.character

  const adjust = (name, level) =>
    button(p.getByRole('group', { name, exact: true }), level).press('Space')
  const base = p.getByRole('combobox', { name: 'Основа' })
  const edit = async () => {
    await button(p, 'Настроить эскиз').press('Enter')
    await base.selectOption('low')
    await adjust('Брови', 'Обычно')
    await adjust('Глаза', 'Ярко')
  }
  await start(p)
  assert.equal(await p.locator('.mixCompare').count(), 0)
  await edit()
  for (const [width, height] of [
    [930, 600],
    [1280, 600],
    [930, 660],
  ]) {
    await p.setViewportSize({ width, height })
    const fits = await p
      .locator('.profileBody')
      .evaluate(
        (body) =>
          body.clientHeight === body.scrollHeight &&
          body.clientWidth === body.scrollWidth &&
          [...body.querySelectorAll('button, select')].every(
            (el) => el.getBoundingClientRect().height >= 24,
          ),
      )
    assert.ok(fits, 'Настройки эскиза не помещаются в окно ' + width + '×' + height)
  }
  const slot = p.getByRole('combobox', { name: 'Эмоция' })
  assert.equal(await slot.locator('option').count(), 5)
  assert.deepEqual(await changed(p), [true, true, false])
  await adjust('Рот', 'Ярко')
  assert.deepEqual(await changed(p), [true, true, true])
  await click(p, 'Сбросить')
  assert.deepEqual(await changed(p), [false, false, false])
  await adjust('Глаза', 'Ярко')
  assert.deepEqual(await changed(p), [false, true, false])
  await slot.selectOption('fear')
  assert.ok(await button(p, 'Сбросить').isDisabled())
  await click(p, 'К эскизам')
  await edit()
  const prompts = []
  p.once('dialog', (d) => {
    prompts.push(d.message())
    return d.dismiss()
  })
  await click(p, 'Применить эскиз')
  assert.deepEqual(prompts, ['Заменить портрет «Радость» новым эскизом?'])
  assert.deepEqual(await changed(p), [true, true, false])
  await click(p, 'К гардеробу')
  assert.deepEqual((await save(p)).doc.character, original)

  await start(p)
  await edit()
  const expected = await p
    .locator('.mixCompare canvas')
    .last()
    .evaluate(async (canvas) => {
      const blob = await new Promise((ok) => canvas.toBlob(ok, 'image/png', 0.91))
      const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
      return Array.from(new Uint8Array(hash))
    })
  p.once('dialog', (d) => d.accept())
  await click(p, 'Применить эскиз')
  await button(p, 'Настроить эскиз').waitFor()
  await click(p, 'К гардеробу')
  const { doc, file, zip } = await save(p)
  const joy = doc.character.portraits.joy
  assert.equal(doc.formatVersion, '2.1')
  assert.notEqual(joy.hash, original.portraits.joy.hash)
  assert.equal(joy.hash, Buffer.from(expected).toString('hex'), 'В проект попал не тот эскиз')
  const png = await zip.file(path(joy)).async('nodebuffer')
  assert.deepEqual(joy, { mime: 'image/png', hash: digest(png) })
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [640, 768])
  assert.deepEqual(doc.character, { ...original, portraits: { ...original.portraits, joy } })
  await p.keyboard.press('Control+z')
  assert.deepEqual((await save(p)).doc.character, original)
  await p.keyboard.press('Control+y')
  assert.deepEqual((await save(p)).doc.character, doc.character)
  await p.close()

  const fresh = await openDemo()
  await open(fresh, file)
  await button(fresh, 'Тихая улыбка').waitFor()
  const reopened = await save(fresh)
  assert.deepEqual(reopened.doc.character, doc.character)
  assert.ok(png.equals(await reopened.zip.file(path(joy)).async('nodebuffer')))
  await fresh.close()
  console.log('PASS настройка мимики: независимые черты, подтверждение, одна отмена, PNG и перенос')
}
