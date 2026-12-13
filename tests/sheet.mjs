// npm run offline && node tests/sheet.mjs
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import JSZip from 'jszip'
import { chromium } from 'playwright-core'
import { button, open, pick, save } from './projects.mjs'

const slots = ['Нейтральное', 'Радость', 'Злость', 'Грусть', 'Страх', 'Удивление']
// Размер файла и границы рисунка на нём, в том числе за первой плиткой 1024 × 1024.
const samples = [
  [228, 442, 0, 0, 228, 442],
  [740, 330, 0, 0, 740, 330],
  [512, 512, 0, 0, 512, 512],
  [1750, 320, 1270, 28, 180, 240],
  [360, 1600, 35, 930, 288, 180],
  [1480, 1440, 800, 700, 430, 536],
]
const names = ['Ж'.repeat(80), 'Щ'.repeat(80)]
const fields = [
  'О персонаже',
  'Внешность',
  'Черты характера',
  'Чего хочет',
  'Чего боится',
  'Под давлением',
  'Внутреннее противоречие',
]
const details = fields.map((s, i) =>
  i === 2
    ? 'Я\u0301'.repeat(600)
    : (s + ' ' + 'Длинное описание на русском. '.repeat(45)).slice(0, 1200),
)
const click = (p, name) => button(p, name).click()

async function portraits(page) {
  await click(page, 'Эмоции')
  for (const [i, name] of slots.entries()) {
    const data = await page.evaluate(
      ([w, h, x, y, dw, dh, n]) => {
        const c = document.createElement('canvas')
        c.width = w
        c.height = h
        const g = c.getContext('2d')
        g.fillStyle = 'rgb(' + (20 + n * 25) + ',30,100)'
        g.fillRect(x, y, dw, dh)
        if (n >= 3) g.clearRect(x + dw / 3, y + dh / 3, dw / 3, dh / 3)
        return c.toDataURL('image/png').split(',')[1]
      },
      [...samples[i], i],
    )
    await pick(page, 'Загрузить ' + name, {
      name: name + '.png',
      mimeType: 'image/png',
      buffer: Buffer.from(data, 'base64'),
    })
    await button(page, 'Заменить ' + name).waitFor()
  }
}

async function exportSheet(page) {
  // Снимаем реальные метрики текста при рисовании, не меняя экспорт.
  await page.evaluate(() => {
    const fill = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (s, x, y, max) {
      if (this.canvas.width === 3200) {
        const m = this.measureText(s)
        ;(this.canvas.metrics ??= []).push({
          s,
          left: x - m.actualBoundingBoxLeft,
          right: x + m.actualBoundingBoxRight,
          top: y - m.actualBoundingBoxAscent,
          bottom: y + m.actualBoundingBoxDescent,
          squeezed: max !== undefined && max < m.width,
        })
      }
      return fill.apply(this, arguments)
    }
  })
  await click(page, 'Лист персонажа')
  const board = page.locator('.sheetPreview')
  await board.waitFor()
  await page.getByText(/длинные описания сокращены/).waitFor()
  const boxes = await board.evaluate((c) => c.metrics)
  assert.equal(
    boxes
      .filter((b) => /^[ЖЩ ]+$/.test(b.s))
      .map((b) => b.s)
      .join('')
      .replaceAll(' ', ''),
    names.join(''),
  )
  assert.ok(boxes.some((b) => b.s.endsWith('…')))
  for (const s of [...fields.map((f) => f.toUpperCase()), ...slots])
    assert.ok(
      boxes.some((b) => b.s === s),
      s,
    )
  for (const [i, b] of boxes.entries()) {
    assert.ok(
      !b.squeezed && b.left >= 88 && b.right <= 3112 && b.top >= 42 && !b.s.startsWith('\u0301'),
      b.s,
    )
    for (const a of boxes.slice(0, i))
      assert.ok(
        a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom,
        a.s + ' / ' + b.s,
      )
  }
  const [download] = await Promise.all([page.waitForEvent('download'), click(page, 'Сохранить PNG')])
  const png = readFileSync(await download.path())
  assert.equal(png.readUInt32BE(16), 3200)
  const height = png.readUInt32BE(20)
  assert.ok(height < 5000 && boxes.every((b) => b.bottom < height - 50))
  return png
}

async function inspectPortraits(page, png) {
  const regions = await page.evaluate(async (data) => {
    const pic = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob())
    const c = document.createElement('canvas')
    c.width = 480
    c.height = 430
    const g = c.getContext('2d', { willReadFrequently: true })
    return Array.from({ length: 6 }, (_, i) => {
      g.drawImage(pic, 100 + i * 504, pic.height - 595, 480, 430, 0, 0, 480, 430)
      const pixels = g.getImageData(0, 0, 480, 430).data
      let minX = 480,
        maxX = 0,
        minY = 430,
        maxY = 0
      for (let y = 0; y < 430; y++)
        for (let x = 0; x < 480; x++) {
          const k = (y * 480 + x) * 4
          if (Math.abs(pixels[k] - (20 + i * 25)) > 4 || Math.abs(pixels[k + 1] - 30) > 4) continue
          minX = Math.min(minX, x)
          maxX = Math.max(maxX, x)
          minY = Math.min(minY, y)
          maxY = Math.max(maxY, y)
        }
      return [minX, maxX, minY, maxY, pixels[(215 * 480 + 240) * 4 + 1]]
    })
  }, png.toString('base64'))
  for (const [i, [x, X, y, Y, green]] of regions.entries()) {
    const [, , , , w, h] = samples[i]
    const scale = Math.min(448 / w, 398 / h)
    assert.ok(Math.abs(X - x + 1 - scale * w) < 4 && Math.abs(Y - y + 1 - scale * h) < 4, slots[i])
    assert.ok(Math.abs(X + x - 479) < 3 && Math.abs(Y + y - 429) < 3, slots[i])
    assert.equal(green > 200, i >= 3)
  }
}

export async function checkSheet(openDemo) {
  const p = await openDemo()
  await p.getByTitle('Меню проекта').click()
  await click(p, 'Переименовать')
  await p.getByRole('dialog').getByRole('textbox').fill('Лист')
  await click(p, 'Готово')
  await click(p, 'Персонаж')
  for (const [i, name] of ['Имя', 'Фамилия'].entries())
    await p.getByLabel(name, { exact: true }).fill(names[i])
  for (const [i, label] of fields.entries()) {
    if (i === 1) await click(p, 'Внешность')
    if (i === 2) await click(p, 'Характер')
    await p.getByLabel(label, { exact: true }).fill(details[i])
  }
  await portraits(p)
  const original = await exportSheet(p)
  await inspectPortraits(p, original)
  const { doc, file } = await save(p)
  assert.deepEqual(
    ['notes', 'appearance', 'traits', 'motivation', 'fear', 'stress', 'contradiction'].map(
      (k) => doc.character[k],
    ),
    details,
  )
  await p.close()
  const fresh = await openDemo()
  await open(fresh, file)
  await button(fresh, 'Лист').waitFor()
  await click(fresh, 'Персонаж')
  assert.ok(original.equals(await exportSheet(fresh)), 'PNG изменился при повторном открытии')
  await fresh.close()
  console.log('PASS лист: 6 пропорций, прозрачность, длинные поля, подписи и повторное открытие')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const zip = await JSZip.loadAsync(readFileSync(process.argv[2] ?? 'offline/Clothmaker-Offline.zip'), {
    checkCRC32: true,
  })
  const dir = mkdtempSync(join(tmpdir(), 'Лист Clothmaker '))
  const path = join(dir, 'Clothmaker.html')
  const errors = []
  let browser
  try {
    writeFileSync(path, await zip.file('Clothmaker.html').async('nodebuffer'))
    browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
    await checkSheet(async () => {
      const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('request', (req) => {
        if (!/^(file|data|blob):/.test(req.url())) errors.push(req.url())
      })
      await page.goto(pathToFileURL(path).href)
      await button(page, 'Городской ритм').waitFor()
      return page
    })
    assert.deepEqual(errors, [])
  } finally {
    await browser?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}
