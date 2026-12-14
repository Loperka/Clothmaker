import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { unzipSync } from 'fflate'
import JSZip from 'jszip'
import { chromium } from 'playwright-core'
import { checkBase, checkConversion } from './projects.mjs'
import { checkLibraryBase } from './libraryBase.mjs'
import { checkCharacter } from './character.mjs'
import { checkWardrobe } from './wardrobe.mjs'
import { checkMovement } from './movement.mjs'
import { checkLayerOrder } from './layers.mjs'
import { checkHandOcclusion } from './handOcclusion.mjs'
import { checkMood } from './mood.mjs'
import { checkAssetLifecycle } from './assetLifecycle.mjs'
import { checkSheet } from './sheet.mjs'
import { checkEmotions } from './emotions.mjs'
import { checkOptions } from './options.mjs'
import { checkMixer } from './mixer.mjs'
import { checkFaceChoice } from './faceChoice.mjs'
import { checkReferences } from './references.mjs'
import { checkPalette } from './palette.mjs'
import { checkCatalogRecovery } from './catalogRecovery.mjs'
import { checkLooks } from './looks.mjs'
import { checkRemoveLook } from './removeLook.mjs'

const archive = process.argv[2] ?? 'offline/Clothmaker-Offline.zip'
const bytes = readFileSync(archive)
const entry = 'Clothmaker.html'
// Смотрим исходные имена до нормализации путей и объединения дубликатов в JSZip.
const names = []
unzipSync(bytes, {
  filter({ name }) {
    names.push(name)
    return false
  },
})
assert.deepEqual(names, [entry])
const zip = await JSZip.loadAsync(bytes, { checkCRC32: true })
const html = await zip.file(entry).async('nodebuffer')
if (!process.argv[2]) {
  assert.ok(html.equals(readFileSync('offline/index.html')), 'HTML в ZIP отличается от сборки')
}

const dir = mkdtempSync(join(tmpdir(), 'Примерка Clothmaker '))
const file = join(dir, entry)
const url = pathToFileURL(file).href
const errors = []
let browser
async function openDemo() {
  // Каждый раз используем чистый профиль, без сохранённых данных предыдущей страницы.
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.context().on('request', (request) => {
    const target = request.url()
    if (target !== url && !/^(data|blob):/.test(target)) errors.push(target)
  })
  page.on('websocket', (socket) => errors.push(socket.url()))
  await page.goto(url)
  assert.equal(await page.evaluate(() => navigator.onLine), false)
  await page.getByRole('button', { name: 'Городской ритм', exact: true }).waitFor()
  assert.equal(await page.locator('.card').count(), 14)
  return page
}

try {
  writeFileSync(file, html)
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const page = await openDemo()
  await page.getByTitle('Меню проекта').click()
  await page.getByRole('button', { name: 'Переименовать' }).click()
  await page.getByRole('dialog').getByRole('textbox').fill('Первая примерка')
  await page.getByRole('button', { name: 'Готово' }).click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Сохранить', exact: true }).click(),
  ])
  assert.equal(download.suggestedFilename(), 'Первая примерка.CltMProj')
  const project = join(dir, download.suggestedFilename())
  await download.saveAs(project)
  await page.close()

  const fresh = await openDemo()
  await fresh.getByTitle('Меню проекта').click()
  const [chooser] = await Promise.all([
    fresh.waitForEvent('filechooser'),
    fresh.getByRole('button', { name: /Открыть файл/ }).click(),
  ])
  await chooser.setFiles(project)
  await fresh.getByRole('button', { name: 'Первая примерка', exact: true }).waitFor()
  if (!process.argv[2]) {
    await checkWardrobe(openDemo)
    await checkMovement(openDemo)
    await checkLayerOrder(openDemo)
    await checkHandOcclusion(openDemo)
    await checkMood(openDemo)
    await checkAssetLifecycle(openDemo)
    await checkBase(openDemo)
    await checkLibraryBase(openDemo)
    await checkConversion(openDemo, browser, url, dir)
    await checkCharacter(openDemo, browser, url)
    await checkSheet(openDemo)
    await checkEmotions(openDemo)
    await checkOptions(openDemo)
    await checkMixer(openDemo)
    await checkFaceChoice(openDemo)
    await checkReferences(openDemo)
    await checkPalette(openDemo)
    await checkCatalogRecovery(openDemo)
    await checkLooks(openDemo, browser, url, dir)
    await checkRemoveLook(openDemo)
  }
} finally {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
  assert.deepEqual(errors, [])
}
console.log('PASS', archive, browser.version(), 'file:// без сети, 14 вещей, проект сохранён и открыт')
