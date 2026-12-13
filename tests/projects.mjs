import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import JSZip from 'jszip'

export const button = (page, name) => page.getByRole('button', { name, exact: true })
export async function pick(page, name, file) {
  const [input] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()])
  await input.setFiles(file)
}
export async function save(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Сохранить').click(),
  ])
  const buffer = readFileSync(await download.path())
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true })
  const doc = JSON.parse(await zip.file('project.json').async('text'))
  return { file: { name: download.suggestedFilename(), buffer, mimeType: 'application/zip' }, doc, zip }
}
export async function open(page, file) {
  await page.getByTitle('Меню проекта').click()
  await pick(page, /Открыть файл/, file)
}
export async function checkBase(openDemo) {
  const page = await openDemo()
  page.on('dialog', (d) => d.accept())
  await page.getByTitle('Меню проекта').click()
  await button(page.getByRole('banner'), 'Манекен').click()
  await pick(page, 'Загрузить свой рисунок', 'artist/Forma-01.png')
  const cut = page.getByLabel('Разделитель 1')
  await cut.fill('400.5')
  await cut.blur()
  await page.getByRole('alert').waitFor()
  assert.ok(await button(page, 'Применить базу').isDisabled())
  await cut.fill('401')
  await button(page, 'Применить базу').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const { doc, file } = await save(page)
  assert.equal(doc.base.views.left.rect.x, 401)
  assert.equal(doc.base.formatVersion, '2.0')
  const fresh = await openDemo()
  await open(fresh, file)
  await button(fresh, doc.name).waitFor()
  assert.equal((await save(fresh)).doc.base.views.right.rect.width, 401)
  await page.close()
  await fresh.close()
  console.log('PASS', '400.5 отклонено, 401 сохранено и открыто')
}

async function changeManifest(zip, doc) {
  zip.file('project.json', JSON.stringify(doc))
  return {
    name: 'Оригинал.CltMProj',
    mimeType: 'application/zip',
    buffer: await zip.generateAsync({ type: 'nodebuffer' }),
  }
}

export async function isolated(browser, url, init) {
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
  if (init) await page.addInitScript(init)
  await page.goto(url)
  await button(page, 'Городской ритм').waitFor()
  return page
}

export async function checkConversion(openDemo, browser, url, dir) {
  const page = await openDemo()
  const { doc, zip } = await save(page)
  assert.equal(doc.formatVersion, '2.1')
  const v2 = { ...doc, formatVersion: '2.0' }
  delete v2.character
  let source = await changeManifest(zip, v2)
  let previous
  if (process.env.CLOTHMAKER_LEGACY_ZIP) {
    const old = await JSZip.loadAsync(readFileSync(process.env.CLOTHMAKER_LEGACY_ZIP), {
      checkCRC32: true,
    })
    const path = join(dir, 'Бета.html')
    writeFileSync(path, await old.file('Clothmaker.html').async('nodebuffer'))
    previous = await isolated(browser, pathToFileURL(path).href)
    const saved = await save(previous)
    assert.equal(saved.doc.formatVersion, '2.0')
    source = saved.file
  }
  const original = join(dir, source.name)
  writeFileSync(original, source.buffer)
  await open(page, original)
  await button(page, 'Городской ритм — копия *').waitFor()
  const converted = await save(page)
  assert.equal(converted.doc.formatVersion, '2.1')
  assert.equal(converted.doc.instances.length, 4)
  assert.notEqual(
    converted.doc.projectId,
    JSON.parse(await (await JSZip.loadAsync(source.buffer)).file('project.json').async('text'))
      .projectId,
  )
  assert.notEqual(converted.file.name, source.name)
  assert.ok(source.buffer.equals(readFileSync(original)))
  await button(page, 'Файл скачан').click()
  await button(page, 'Городской ритм — копия').waitFor()
  if (previous) {
    await open(previous, converted.file)
    await previous.getByText(/Версия формата не поддерживается/).waitFor()
    await previous.close()
    console.log('PASS', 'Реальная бета 2.0 отклонила 2.1')
  }
  const invalid = await isolated(browser, url)
  await open(invalid, await changeManifest(zip, { ...doc, formatVersion: '2.0' }))
  await invalid.getByText(/Карточку персонажа нельзя/).waitFor()
  await button(invalid, 'Городской ритм').waitFor()
  await invalid.close()
  await page.close()

  // Имитируем старый снимок и отмену системного диалога. Встроенная база и вещи
  // уже загружены к моменту чтения истории, поэтому копии картинок не нужны.
  const desktop = await browser.newPage({ offline: true })
  await desktop.addInitScript(
    (old) => {
      const data = new Map(
        Object.entries({
          'meta-history': ['old'],
          'meta-old': old,
          'meta-resume': true,
        }).map(([key, val]) => [key, new TextEncoder().encode(JSON.stringify(val))]),
      )
      window.calls = []
      window.clothmakerAPI = {
        onOpen: () => {},
        onClose: (cb) => {
          window.closeRequest = cb
        },
        ready: () => {},
        reset: () => {},
        load: async (key) => data.get(key),
        put: async (key, val) => data.set(key, val),
        forget: async (key) => data.delete(key),
        dirty: (value) => {
          window.dirty = value
        },
        close: () => {
          window.closedByApp = true
        },
        save: async (name, bytes, reuse, copyOf) => {
          window.calls.push([name, reuse, copyOf])
          if (window.calls.length === 2) throw Error('Нет места для копии')
          return false
        },
      }
      window.hasRecovery = () =>
        JSON.parse(new TextDecoder().decode(data.get('meta-resume21') ?? data.get('meta-resume')))
    },
    { ...v2, preview: v2.base.line },
  )
  await desktop.goto(url)
  await button(desktop, 'Восстановить').click()
  await button(desktop, 'Городской ритм — копия *').waitFor()
  await desktop.keyboard.press('Control+s')
  await desktop.waitForFunction(() => window.calls.length === 1)
  await desktop.getByTitle('Меню проекта').click()
  await button(desktop, 'Сохранить как…').click()
  await desktop.getByText('Нет места для копии').waitFor()
  await desktop.evaluate(() => window.closeRequest())
  await button(desktop.getByRole('dialog'), 'Сохранить').click()
  await desktop.waitForFunction(() => window.calls.length === 3)
  await desktop.locator('.busy').waitFor({ state: 'hidden' })
  const state = await desktop.evaluate(() => ({
    dirty: window.dirty,
    recovery: window.hasRecovery(),
    closed: !!window.closedByApp,
    calls: window.calls,
  }))
  assert.deepEqual(state, {
    dirty: true,
    recovery: true,
    closed: false,
    calls: Array(3).fill(['Городской ритм — копия.CltMProj', false, 'Городской ритм.CltMProj']),
  })
  await desktop.close()

  // Искажаем выход воркера в тестовой странице. Невалидный ZIP не должен дойти до скачивания.
  const broken = await isolated(browser, url, () => {
    const send = Worker.prototype.postMessage
    Worker.prototype.postMessage = function (payload, ...args) {
      if (payload.pack?.['project.json']) {
        const project = JSON.parse(payload.pack['project.json'])
        project.base.views.right.rect.width = 400.5
        payload.pack['project.json'] = JSON.stringify(project)
      }
      return send.call(this, payload, ...args)
    }
  })
  let downloads = 0
  broken.on('download', () => downloads++)
  await button(broken, 'Сохранить').click()
  await broken.getByText(/Некорректное описание проекта/).waitFor()
  assert.equal(downloads, 0)
  await broken.close()
  console.log(
    'PASS',
    '2.0 → новая копия 2.1, восстановление, отмена, ошибка записи и проверка перед скачиванием',
  )
}
