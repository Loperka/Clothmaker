import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { button, open, pick, save } from './projects.mjs'
import { checkInvisibleEdits } from './invisibleEdits.mjs'

// A real one-view item. The hooked end makes an accidental mirror/copy visible.
async function library(p) {
  await button(p, 'Создать пак').click()
  for (const [view, width, x, y] of [
    ['front', 560, 103, 452],
    ['right', 400, 219, 484],
  ]) {
    await button(p, 'Добавить вещь').click()
    const png = await p.evaluate(
      ({ width, x, y }) => {
        const c = document.createElement('canvas')
        c.width = width
        c.height = 1080
        const g = c.getContext('2d')
        g.fillStyle = '#0CB196'
        g.fillRect(x, y, 24, 12)
        g.fillStyle = '#F8B92B'
        g.fillRect(x, y, 7, 18)
        return c.toDataURL().split(',')[1]
      },
      { width, x, y },
    )
    await p.locator('.creator select').first().selectOption('hands')
    await p.locator('.part select').first().selectOption(view)
    await pick(p, 'Контур или плоский рисунок PNG', {
      name: view + '.png',
      mimeType: 'image/png',
      buffer: Buffer.from(png, 'base64'),
    })
    await button(p, /Рисунок .*заменить/).waitFor()
    p.once('dialog', (d) => d.accept())
    await button(p, 'Проверить посадку').click()
    await button(p, 'Сохранить в черновики').click()
    await p.locator('.toast').click()
  }
  await p.getByPlaceholder('Название библиотеки').fill('Манжеты')
  const [dl] = await Promise.all([p.waitForEvent('download'), button(p, 'Сохранить библиотеку').click()])
  const buffer = readFileSync(await dl.path())
  await p.locator('.toast').click()
  await p.close()
  return { name: dl.suggestedFilename(), mimeType: 'application/zip', buffer }
}

// Compare the four decoded view crops of actual downloaded PNGs.
async function output(p, cut = false) {
  await button(p, 'Экспорт').click()
  if (cut) await p.getByLabel('Что экспортировать').selectOption('clothes')
  const [dl] = await Promise.all([p.waitForEvent('download'), button(p, 'Сохранить PNG').click()])
  await p.locator('.toast').click()
  return p.evaluate(
    async (bytes) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + bytes)).blob())
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      img.close()
      return Promise.all(
        [
          [0, 400],
          [400, 400],
          [800, 560],
          [1360, 560],
        ].map(async ([x, width]) => {
          const pixels = g.getImageData(x, 0, width, c.height).data
          return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', pixels)))
        }),
      )
    },
    readFileSync(await dl.path()).toString('base64'),
  )
}

export async function checkHandOcclusion(openDemo) {
  const file = await library(await openDemo())
  await checkInvisibleEdits(openDemo, file)
  const p = await openDemo()
  const original = await output(p),
    cut = await output(p, true)
  await open(p, file)
  await button(p, 'front').click()
  for (const [base, image] of [
    [original, await output(p)],
    [cut, await output(p, true)],
  ]) {
    assert.notDeepEqual(image[2], base[2])
    for (const i of [0, 1, 3]) assert.deepEqual(image[i], base[i], 'Front cuff changed another view')
  }
  await button(p.locator('.cards'), 'front').click({ button: 'right' })
  await button(p, 'right').click()
  const worn = await output(p)
  assert.notDeepEqual(worn[0], original[0])
  assert.deepEqual(worn.slice(1), original.slice(1))
  const previous = await save(p)
  await p.locator('.toast').click()
  await p.getByTitle('Показать детали и порядок').click()
  const row = p.locator('.layer').filter({ hasText: 'right' })
  await row.getByTitle('Скрыть').click()
  assert.deepEqual(await output(p), original)
  await row.getByTitle('Показать', { exact: true }).click()
  const opacity = p.locator('.props input[type=range]').first()
  await opacity.press('Home')
  assert.deepEqual(await output(p), original)
  await opacity.press('End')
  const offset = p.locator('.props .field input').first()
  await offset.fill('600')
  await offset.press('Enter')
  assert.deepEqual(await output(p), original)
  await p.getByTitle('Сбросить посадку').click()
  assert.deepEqual(await output(p), worn)
  await p.close()

  const fresh = await openDemo()
  await open(fresh, previous.file)
  await fresh.locator('.layerName').filter({ hasText: 'right' }).waitFor()
  assert.deepEqual(await output(fresh), worn)
  assert.deepEqual({ ...(await save(fresh)).doc, savedAt: previous.doc.savedAt }, previous.doc)
  await fresh.close()
  console.log(
    'PASS',
    'Кисти: раздельные ракурсы PNG и .CltMLib, перекрытия, скрытие, прозрачность, смещение и перенос',
  )
}
