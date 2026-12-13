// npm run build && node tests/desktop-save.mjs (Windows, unpackaged Electron).
import { _electron } from 'playwright-core'
import { createRequire } from 'node:module'
import {
  mkdtempSync,
  mkdirSync,
  rmSync,
  realpathSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { button, open } from './projects.mjs'

const root = mkdtempSync(join(tmpdir(), 'Clothmaker Проверка '))
const profile = join(root, 'profile')
const files = join(root, 'files')
const projectPath = (name) => join(files, name + '.CltMProj')
const read = async (file) => {
  const zip = await JSZip.loadAsync(readFileSync(file), { checkCRC32: true })
  return JSON.parse(await zip.file('project.json').async('text'))
}
// Never inherit developer servers, NODE_OPTIONS or CI credentials.
const env = {
  HOME: root,
  XDG_CONFIG_HOME: root,
  XDG_CACHE_HOME: root,
  USERPROFILE: root,
  APPDATA: root,
  LOCALAPPDATA: root,
  TMP: root,
  TEMP: root,
  TMPDIR: root,
}
for (const name of ['SystemRoot', 'WINDIR', 'ComSpec', 'PATH', 'PATHEXT', 'SystemDrive', 'LANG'])
  if (process.env[name]) env[name] = process.env[name]
let app
try {
  mkdirSync(profile)
  mkdirSync(files)
  app = await _electron.launch({
    executablePath: createRequire(import.meta.url)('electron'),
    args: ['--disable-gpu', '--user-data-dir=' + profile, process.cwd()],
    env,
    timeout: 30000,
  })
  const actual = await app.evaluate(({ app }) => ({
    profile: app.getPath('userData'),
    session: app.getPath('sessionData'),
    electron: process.versions.electron,
    platform: process.platform,
  }))
  assert.equal(actual.platform, process.platform)
  assert.equal(realpathSync(actual.profile), realpathSync(profile))
  assert.equal(realpathSync(actual.session), realpathSync(profile))
  console.log('Isolated Electron', actual.platform, actual.electron)
  const p = await app.firstWindow({ timeout: 30000 })
  p.setDefaultTimeout(15000)
  await p.setViewportSize({ width: 1280, height: 840 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await button(p, 'Городской ритм').waitFor()
  assert.deepEqual(await p.evaluate(() => [location.protocol, typeof window.clothmakerAPI?.save]), [
    'file:',
    'function',
  ])
  const click = (name) => button(p, name).click()
  const toast = (text) => p.locator('.toast').filter({ hasText: text }).click()
  const select = (file, hold = false) =>
    app.evaluate(
      ({ dialog }, { filePath, hold }) => {
        const opened = Promise.withResolvers(),
          gate = Promise.withResolvers()
        const choose = async () => {
          opened.resolve()
          choose.calls++
          if (hold) await gate.promise
          return filePath ? { canceled: false, filePath } : { canceled: true }
        }
        choose.calls = 0
        choose.opened = opened.promise
        choose.release = () => gate.resolve()
        dialog.showSaveDialog = choose
      },
      { filePath: file, hold },
    )
  const calls = async (n) =>
    assert.equal(await app.evaluate(({ dialog }) => dialog.showSaveDialog.calls), n)
  const opened = () =>
    app.evaluate(({ dialog }) =>
      Promise.race([
        dialog.showSaveDialog.opened,
        new Promise((_, reject) => setTimeout(() => reject(Error('Save As was not shown')), 15000)),
      ]),
    )
  const first = projectPath('Мой проект')
  await select(join(files, 'Мой проект'))
  await click('Сохранить')
  await toast('Проект сохранён')
  await calls(1)
  const before = readFileSync(first)
  const doc = await read(first)
  assert.equal(doc.formatVersion, '2.1')
  assert.equal(doc.name, 'Городской ритм')

  await p.getByTitle('Меню проекта').click()
  await click('Переименовать')
  await p.getByRole('dialog').getByRole('textbox').fill('Новая версия')
  await click('Готово')
  await select(null)
  await p.getByTitle('Меню проекта').click()
  await click('Сохранить как…')
  await opened()
  await p.locator('.busy').waitFor({ state: 'hidden' })
  await calls(1)
  await button(p, 'Новая версия *').waitFor()
  assert.ok(readFileSync(first).equals(before))
  await p.keyboard.press('Control+s')
  await toast('Проект сохранён')
  await calls(1)
  assert.equal((await read(first)).name, 'Новая версия')
  assert.ok(readFileSync(first + '.bak').equals(before))
  assert.equal(readFileSync(join(profile, 'studio-v2', 'meta-resume21'), 'utf8'), 'false')
  console.log('PASS Save, canceled Save As, Ctrl+S reuses path, exact backup')

  // Synthetic scheduling, not a claim that the busy overlay accepts pointer input.
  // Stop A first in the renderer's pack worker, then in the native file chooser.
  const occupied = projectPath('Занято')
  writeFileSync(occupied, before)
  const fresh = [projectPath('После упаковки'), projectPath('После диалога')]
  for (const [phase, output] of fresh.entries()) {
    if (phase === 1) {
      await open(p, first)
      await button(p, 'Новая версия').waitFor()
    }
    await select(occupied, phase === 1)
    if (phase === 0)
      await p.evaluate(() => {
        const send = Worker.prototype.postMessage
        Worker.prototype.postMessage = function (payload, ...rest) {
          if (payload.pack?.['project.json']) {
            Worker.prototype.postMessage = send
            window.releasePack = () => send.call(this, payload, ...rest)
            return
          }
          return send.call(this, payload, ...rest)
        }
      })
    await p.getByTitle('Меню проекта').click()
    await click('Сохранить как…')
    if (phase === 0) await p.waitForFunction(() => typeof window.releasePack === 'function')
    else await opened()
    await p.getByTitle('Меню проекта').dispatchEvent('click')
    await button(p, /Новый образ/).dispatchEvent('click')
    await button(p, 'Новый образ').waitFor()
    await p.evaluate(() => window.clothmakerAPI.load('meta-resume21')) // fence after reset
    if (phase === 0) await p.evaluate(() => window.releasePack())
    else await app.evaluate(({ dialog }) => dialog.showSaveDialog.release())
    await p.locator('.busy').waitFor({ state: 'hidden' })
    await calls(phase)
    assert.ok(readFileSync(occupied).equals(before), 'Late Save As changed the old target')
    assert.equal(await p.getByText('Проект сохранён', { exact: true }).count(), 0)
    await select(output)
    await click('Сохранить')
    await toast('Проект сохранён')
    await calls(1)
    assert.equal((await read(output)).name, 'Новый образ')
  }
  console.log('PASS new project during packing or Save As cannot inherit a late path')

  // Two real IPC messages in order. A committed write may finish, but reset must
  // detach its path, even if the native writer is still flushing or renaming.
  const after = projectPath('После записи')
  await select(after)
  const oldBytes = readFileSync(fresh[1])
  const saved = await p.evaluate(async (data) => {
    const api = window.clothmakerAPI
    const pending = api.save('Проект A.CltMProj', Uint8Array.fromBase64(data), true)
    await api.reset()
    return pending
  }, before.toString('base64'))
  await click('Сохранить')
  await toast('Проект сохранён')
  await calls(1)
  assert.ok(readFileSync(fresh[1]).equals(before))
  assert.ok(readFileSync(fresh[1] + '.bak').equals(oldBytes))
  assert.equal((await read(after)).name, 'Новый образ')
  console.log('PASS reset detached the old path, earlier IPC result:', saved)

  // Build a real on-disk 2.0 fixture from the saved 2.1 demo.
  const legacy = projectPath('Прежний')
  const copy = projectPath('Отдельная копия')
  const zip = await JSZip.loadAsync(before)
  delete doc.character
  zip.file('project.json', JSON.stringify({ ...doc, formatVersion: '2.0' }))
  const source = await zip.generateAsync({ type: 'nodebuffer' })
  writeFileSync(legacy, source)
  await open(p, legacy)
  await button(p, 'Городской ритм — копия *').waitFor()
  for (const [file, message] of [
    [legacy, 'другое имя'],
    [occupied, 'уже существует'],
    [copy, 'Проект сохранён'],
  ]) {
    await select(file)
    await click('Сохранить')
    await toast(message)
    await calls(1)
    assert.ok(readFileSync(legacy).equals(source) && readFileSync(occupied).equals(before))
  }
  const converted = await read(copy)
  assert.equal(converted.formatVersion, '2.1')
  assert.notEqual(converted.projectId, doc.projectId)
  await open(p, first)
  await button(p, 'Новая версия').waitFor()
  await open(p, copy)
  await button(p, 'Городской ритм — копия').waitFor()
  console.log('PASS 2.0 source and occupied path preserved, 2.1 copy reopened')

  // Synthetic IPC contention, not a second UI click. One exclusive copy must win.
  const race = projectPath('Спор за имя')
  await select(race)
  const results = await p.evaluate(async () => {
    const send = async (value) => {
      try {
        return await window.clothmakerAPI.save(
          'Копия.CltMProj',
          new Uint8Array(65536).fill(value),
          false,
          'Оригинал.CltMProj',
        )
      } catch (e) {
        return String(e)
      }
    }
    return Promise.all([send(1), send(2)])
  })
  await calls(2)
  assert.equal(results.filter((r) => r === true).length, 1)
  assert.match(
    results.find((r) => r !== true),
    /уже существует/,
  )
  assert.ok(readFileSync(race).equals(Buffer.alloc(65536, results.indexOf(true) + 1)))
  assert.deepEqual(
    readdirSync(files).sort(),
    [first, first + '.bak', legacy, occupied, copy, race, ...fresh, fresh[1] + '.bak', after]
      .map((f) => basename(f))
      .sort(),
  )
  assert.deepEqual(errors, [])
  console.log('PASS concurrent IPC copy, one complete winner, no partial files')
} finally {
  if (app) {
    const child = app.process()
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'exit')
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
      await closed
    }
  }
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}
