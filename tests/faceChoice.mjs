import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { button, open, pick, save } from './projects.mjs'

const fill = 'Заполнить пустые места эскизами'
const face = 'Лицо эскизов'
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const focused = (control) => control.evaluate((el) => document.activeElement === el)
const frames = (p) =>
  p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))))

// Keep PNG encoding pending until the cancel key or a late UI action runs.
async function holdFill(p) {
  await p.evaluate(() => {
    const proto = HTMLCanvasElement.prototype
    const encode = proto.toBlob
    const pending = []
    proto.toBlob = function (...args) {
      if (this.width === 640 && this.height === 768) pending.push(() => encode.apply(this, args))
      else encode.apply(this, args)
    }
    window.resumePortraits = () => {
      proto.toBlob = encode
      pending.forEach((start) => start())
      return pending.length
    }
  })
  await button(p, fill).click()
  await p.locator('.busy').waitFor()
}

export async function checkFaceChoice(openDemo) {
  const p = await openDemo()
  const click = (name) => button(p, name).click()
  const chart = p.locator('.emotionChart')
  const portrait = async () => {
    await click('Персонаж')
    await click('Эмоции')
  }
  const drawings = () => chart.locator('canvas').evaluateAll((cs) => cs.map((c) => c.toDataURL()))
  const radio = (name) => p.getByRole('radio', { name, exact: true })
  const spots = p.getByRole('checkbox', { name: 'Веснушки' })
  const fits = async () => {
    await frames(p)
    assert.ok(
      await p
        .locator('.profileBody')
        .evaluate(
          (body) =>
            body.clientWidth === body.scrollWidth &&
            body.clientHeight === body.scrollHeight &&
            [...body.querySelectorAll('button,label')].every((e) => e.clientWidth >= e.scrollWidth),
        ),
    )
  }
  await portrait()
  const original = await drawings()
  for (const [width, height] of [
    [930, 600],
    [1430, 920],
  ]) {
    await p.setViewportSize({ width, height })
    await fits()
    await button(p, face).press('Enter')
    await fits()
    assert.ok(await focused(radio('Классические')))
    const examples = await p
      .locator('.faceOption canvas')
      .evaluateAll((cs) => cs.map((c) => [c.clientWidth, c.toDataURL()]))
    assert.equal(new Set(examples.map(([, src]) => src)).size, 3)
    assert.ok(examples.every(([width]) => width >= 92))
    await p.keyboard.press('ArrowRight')
    assert.ok(await radio('Круглые').isChecked())
    await p.keyboard.press('Shift+Tab')
    assert.ok(await focused(spots))
    await p.keyboard.press('Space')
    assert.ok(await spots.isChecked())
    await p.keyboard.press('Shift+Tab')
    assert.ok(await focused(button(p, 'Выбрать лицо')))
    await p.keyboard.press('Tab')
    assert.ok(await focused(spots))
    await button(p, 'По умолчанию').press('Enter')
    assert.ok(await focused(radio('Классические')))
    assert.ok(!(await spots.isChecked()))
    await p.keyboard.press('ArrowRight')
    await p.locator('.facePicker p').click()
    assert.ok(await focused(radio('Круглые')))
    await p.keyboard.press('Escape')
    await chart.waitFor()
    await frames(p)
    assert.ok(await focused(button(p, face)))
    assert.deepEqual(await drawings(), original)
  }
  await click(face)
  await radio('Миндалевидные').check()
  await spots.check()
  await button(p, 'Выбрать лицо').press('Enter')
  await frames(p)
  assert.ok(await focused(button(p, face)))
  const changed = await drawings()
  assert.equal(changed.length, 16)
  assert.ok(changed.every((v, i) => v !== original[i]))
  await click('К гардеробу')
  assert.ok(await p.getByTitle('Отменить (Ctrl Z)').isDisabled())
  await portrait()
  assert.deepEqual(await drawings(), changed)
  await click('Настроить эскиз')
  const joy = sha(
    Buffer.from(
      await p
        .locator('.mixCompare canvas')
        .last()
        .evaluate((c) => c.toDataURL().split(',')[1]),
      'base64',
    ),
  )
  await click('К эскизам')

  // One imported portrait stays untouched even when the remaining five are filled.
  const art = Buffer.from(
    await p.evaluate(() => {
      const c = document.createElement('canvas')
      c.width = 37
      c.height = 29
      c.getContext('2d').fillRect(5, 2, 24, 17)
      return c.toDataURL().split(',')[1]
    }),
    'base64',
  )
  await pick(p, 'Загрузить Страх', { name: 'Своя.png', mimeType: 'image/png', buffer: art })
  await p.getByText('1 из 6 портретов').waitFor()
  await holdFill(p)
  await p.keyboard.press('Escape')
  assert.equal(await p.evaluate(() => window.resumePortraits()), 5)
  await p.locator('.busy').waitFor({ state: 'hidden' })
  assert.ok(await p.getByText('1 из 6 портретов').isVisible())
  await click(fill)
  await p.getByText('6 из 6 портретов').waitFor()
  await p.setViewportSize({ width: 930, height: 600 })
  await fits()
  await click('К гардеробу')
  const saved = await save(p)
  const refs = saved.doc.character.portraits
  assert.equal(saved.doc.formatVersion, '2.1')
  assert.equal(refs.joy.hash, joy)
  assert.equal(refs.fear.hash, sha(art))
  assert.ok(art.equals(await saved.zip.file('blobs/' + refs.fear.hash + '.png').async('nodebuffer')))
  await p.keyboard.press('Control+z')
  await portrait()
  assert.ok(await p.getByText('1 из 6 портретов').isVisible())
  await click('К гардеробу')
  await p.keyboard.press('Control+y')
  await portrait()
  assert.ok(await p.getByText('6 из 6 портретов').isVisible())
  await click('К гардеробу')
  p.once('dialog', (d) => d.accept())
  await open(p, saved.file)
  await p.getByTitle('Меню проекта').filter({ hasText: /ритм$/ }).waitFor()
  await portrait()
  assert.deepEqual(await drawings(), original)
  await click('К гардеробу')
  assert.deepEqual((await save(p)).doc.character, saved.doc.character)
  await p.close()
  console.log(
    'PASS лицо эскизов: выбор и отмена, ручной портрет, отложенная отрисовка, одна отмена и повторное открытие',
  )
}
