// Isolated launcher shared by the Windows tests. Each process owns a fresh test directory.
import { _electron } from 'playwright-core'
import { createRequire } from 'node:module'
import { mkdtempSync, mkdirSync, rmSync, realpathSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { button } from './projects.mjs'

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
async function start(profile) {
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
  const releaseDialog = () => app.evaluate(({ dialog }) => dialog.showSaveDialog.release())
  const restart = async () => {
    await stop()
    return start(profile)
  }
  return {
    p,
    click,
    toast,
    select,
    calls,
    opened,
    releaseDialog,
    restart,
    errors,
    profile,
    files,
    read,
    projectPath,
  }
}

async function stop() {
  if (app) {
    const child = app.process()
    if (child.exitCode === null && child.signalCode === null) {
      const closed = once(child, 'exit')
      await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
      await closed
    }
    app = undefined
  }
}

// Busy controls are inert for real input. Dispatch directly to simulate
// a late document replacement and wait for its reset IPC to finish.
export async function replaceBehindVeil(p) {
  await p.getByTitle('Меню проекта').dispatchEvent('click')
  await p.locator('header .popup button').filter({ hasText: 'Новый проект' }).dispatchEvent('click')
  await p.locator('header .file strong').filter({ hasText: 'Новый проект' }).waitFor()
  await p.evaluate(() => window.clothmakerAPI.load('meta-resume21'))
}

export async function runDesktop(check) {
  try {
    mkdirSync(files)
    mkdirSync(profile)
    await check(await start(profile))
  } finally {
    await stop()
    rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}
