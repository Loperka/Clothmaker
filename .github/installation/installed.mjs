// Run only after the clean NSIS installation. No source main, mocked dialogs or writer stubs.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const { RUNNER_TEMP, LOCALAPPDATA, GITHUB_REF, GITHUB_REPOSITORY, RUNNER_ENVIRONMENT } = process.env
assert.ok(process.platform === 'win32' && RUNNER_ENVIRONMENT === 'github-hosted')
assert.equal(GITHUB_REPOSITORY, 'Loperka/Clothmaker')
assert.equal(GITHUB_REF, 'refs/heads/qa/windows-install-1fe4eea')
const require = createRequire(resolve('studio/package.json'))
const { _electron } = require('playwright-core')
const JSZip = require('jszip')
const exe = join(LOCALAPPDATA, 'Programs', 'Clothmaker', 'Clothmaker.exe')
const output = resolve('evidence')
const files = join(RUNNER_TEMP, 'Clothmaker-test-files')
const first = join(files, 'Городской ритм.CltMProj')
const second = join(files, 'Городской ритм — образы.CltMProj')
const hands = join(files, 'Кисти · ' + basename(second))
const sha = (data) => createHash('sha256').update(data).digest('hex')
const digest = (file) => sha(readFileSync(file))
const same = (path, expected) =>
  assert.equal(realpathSync(path).toLowerCase(), realpathSync(expected).toLowerCase())
const env = {}
for (const k of [
  'SystemRoot',
  'WINDIR',
  'ComSpec',
  'PATH',
  'PATHEXT',
  'SystemDrive',
  'USERPROFILE',
  'APPDATA',
  'LOCALAPPDATA',
  'TEMP',
  'TMP',
  'LANG',
])
  if (process.env[k]) env[k] = process.env[k]
mkdirSync(output)
mkdirSync(files)

async function archive(file) {
  const zip = await JSZip.loadAsync(readFileSync(file), { checkCRC32: true })
  const doc = JSON.parse(await zip.file('project.json').async('text'))
  const portraits = Object.values(doc.character.portraits)
  assert.equal(portraits.length, 6)
  for (const { hash } of portraits)
    assert.equal(sha(await zip.file('blobs/' + hash + '.png').async('nodebuffer')), hash)
  console.log('Verified project', doc.formatVersion, 'CRC32, six PNG hashes, SHA-256', digest(file))
  return doc
}
async function run(n, task) {
  const profile = join(RUNNER_TEMP, 'Clothmaker-empty-' + n)
  mkdirSync(profile)
  assert.deepEqual(readdirSync(profile), [])
  const app = await _electron.launch({
    executablePath: exe,
    cwd: dirname(exe),
    env,
    timeout: 45000,
    args: ['--user-data-dir=' + profile, ...(n === 1 ? [] : [n === 2 ? second : hands])],
  })
  // Playwright disposes the Electron application object as part of close().
  const child = app.process()
  try {
    const meta = await app.evaluate(({ app }) => ({
      app: app.getAppPath(),
      exe: process.execPath,
      packaged: app.isPackaged,
      profile: app.getPath('userData'),
      pid: process.pid,
      version: app.getVersion(),
      product: app.getName(),
      electron: process.versions.electron,
      arch: process.arch,
    }))
    assert.ok(meta.packaged)
    same(meta.exe, exe)
    same(meta.app, join(dirname(exe), 'resources', 'app.asar'))
    same(meta.profile, profile)
    assert.equal(meta.product.toLowerCase(), 'clothmaker')
    assert.equal(meta.version, '1.0.0-beta.1')
    assert.equal(meta.arch, 'x64')
    assert.equal(meta.electron, '42.2.0')
    console.log(
      'PASS installed packaged app on empty profile',
      n,
      'PID',
      meta.pid,
      meta.product,
      meta.version,
      meta.arch,
      'Electron',
      meta.electron,
    )
    const p = await app.firstWindow({ timeout: 30000 })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(30000)
    const button = (name) => p.getByRole('button', { name, exact: true })
    const click = (name) => button(name).click()
    const active = p.locator('select[data-outfit]')
    const ready = () => p.locator('.busy').waitFor({ state: 'hidden' })
    const shot = async (name) => {
      await p.evaluate(async () => {
        await document.fonts.ready
      })
      const png = await p.screenshot({ path: join(output, name + '.png'), animations: 'disabled' })
      assert.ok(png.length > 20000)
      console.log('Evidence', name + '.png', png.readUInt32BE(16) + 'x' + png.readUInt32BE(20), sha(png))
    }
    const save = async (label, file) => {
      assert.ok(!existsSync(file))
      // Keep the app's suggested name. Direct only the initial folder to the clean test directory.
      // Let the real Windows dialog return its own result, without supplying a mock selection.
      await app.evaluate(
        ({ dialog }, { file, expected }) => {
          const real = dialog.showSaveDialog.bind(dialog)
          dialog.qaChoice = null
          dialog.showSaveDialog = async (window, options) => {
            dialog.showSaveDialog = real
            if (options.defaultPath !== expected)
              throw Error('Unexpected suggested filename: ' + options.defaultPath)
            const result = await real(window, { ...options, defaultPath: file })
            dialog.qaChoice = { canceled: result.canceled, filePath: result.filePath }
            return result
          }
        },
        { file, expected: basename(file) },
      )
      const watcher = promisify(execFile)(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-File',
          fileURLToPath(new URL('dialog.ps1', import.meta.url)),
          String(meta.pid),
          file,
        ],
        { timeout: 45000 },
      )
      const [result] = await Promise.all([watcher, click(label)])
      console.log(result.stdout.trim())
      await ready()
      const chosen = await app.evaluate(({ dialog }) => dialog.qaChoice)
      console.log(
        'Windows Save As result:',
        chosen,
        'test files:',
        readdirSync(files),
        'toast:',
        await p.locator('.toast').allTextContents(),
      )
      assert.equal(chosen?.canceled, false)
      assert.ok(existsSync(file), 'No native project file')
      same(chosen.filePath, file)
    }
    if (n === 1) await button('Городской ритм').waitFor()
    else await active.waitFor()
    await ready()
    assert.equal(await p.locator('.card').count(), 14)
    assert.equal(await p.evaluate(() => typeof window.clothmakerAPI?.save), 'function')
    assert.equal(
      fileURLToPath(p.url()).toLowerCase(),
      join(meta.app, 'out', 'renderer', 'index.html').toLowerCase(),
    )
    // The toolbar becomes available before async composition completes.
    // Wait for ink in all four real stage views, not just for a mounted canvas.
    await p.waitForFunction(() => {
      const c = document.querySelector('.stage .paper > canvas')
      if (!c || c.width !== 1920 || c.height !== 1080) return false
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      for (let left = 0; left < 1920; left += 480) {
        let ink = 0
        for (let y = 16; y < 1080; y += 16)
          for (let x = left + 8; x < left + 480; x += 16) {
            const i = (y * 1920 + x) * 4
            if (pixels[i + 3] > 128 && pixels[i + 2] < 180) ink++
          }
        if (ink < 20) return false
      }
      return true
    })
    await task({ p, click, active, save, shot, ready })
    assert.deepEqual(errors, [])
    await app.close()
    assert.equal(child.exitCode, 0)
    return meta.pid
  } finally {
    if (child.exitCode === null) await app.evaluate(({ app }) => app.exit(1)).catch(() => {})
  }
}

let sourceHash, copyHash, final, handHash
const beforePid = await run(1, async ({ p, click, active, save, shot, ready }) => {
  await shot('wardrobe')
  await click('Персонаж')
  await p.getByLabel('Имя', { exact: true }).fill('Лина')
  await click('Эмоции')
  await click('Лицо эскизов')
  await p.getByRole('radio', { name: 'Миндалевидные' }).check()
  await p.getByRole('checkbox', { name: 'Веснушки' }).check()
  await shot('face')
  await click('Выбрать лицо')
  await click('Заполнить пустые места эскизами')
  await p.getByText('6 из 6 портретов').waitFor()
  await click('К гардеробу')
  await save('Сохранить', first)
  const one = await archive(first)
  assert.equal(one.formatVersion, '2.1')
  assert.equal(one.character.firstName, 'Лина')
  sourceHash = digest(first)
  await click('Второй образ')
  await save('Сохранить копию 2.2', second)
  await active.waitFor()
  const two = await archive(second)
  assert.equal(two.formatVersion, '2.2')
  assert.deepEqual(two.character, one.character)
  assert.notEqual(two.projectId, one.projectId)
  const original = digest(second)
  await p.locator('.cardBody').first().click()
  await active.focus()
  await p.keyboard.press('Control+s')
  await p.locator('.toast').filter({ hasText: 'Проект сохранён' }).waitFor()
  await ready()
  assert.equal(digest(second + '.bak'), original)
  final = await archive(second)
  assert.equal(final.instances.length, two.instances.length + 1)
  assert.deepEqual(final.otherLooks, two.otherLooks)
  assert.equal(digest(first), sourceHash)
  copyHash = digest(second)
  console.log(
    'PASS native 2.1 and separate 2.2 saved, one extra garment via Ctrl+S, exact backup and intact source',
  )
})
const afterPid = await run(2, async ({ p, click, active, shot, save }) => {
  assert.equal(await active.inputValue(), final.activeLook.id)
  assert.equal(await active.locator('option').count(), 2)
  assert.equal(await p.locator('.layer[draggable=true]').count(), final.instances.length)
  await click('Персонаж')
  assert.equal(await p.getByLabel('Имя', { exact: true }).inputValue(), 'Лина')
  await click('Эмоции')
  await p.getByText('6 из 6 портретов').waitFor()
  await p.waitForFunction(() => {
    const images = [...document.querySelectorAll('.portraitThumb img')]
    return images.length === 6 && images.every((img) => img.complete && img.naturalWidth === 640)
  })
  await shot('reopened')
  await click('К гардеробу')
  await p.getByTitle('Меню проекта').click()
  await p.getByRole('banner').getByRole('button', { name: 'Манекен', exact: true }).click()
  await p.waitForFunction(() => document.querySelector('.handOption button')?.disabled === false)
  const previews = await p
    .locator('.handOption canvas')
    .evaluateAll((cs) => cs.map((c) => c.toDataURL()))
  assert.equal(previews.length, 2)
  assert.notEqual(previews[0], previews[1])
  await shot('hands')
  await save('Сохранить копию с новым контуром кистей', hands)
  const next = await archive(hands)
  assert.equal(final.base.version, '1.0.3')
  assert.equal(next.base.version, '1.0.4')
  assert.equal(next.formatVersion, '2.2')
  assert.notEqual(next.projectId, final.projectId)
  assert.equal(next.name, 'Кисти · ' + final.name)
  for (const key of ['character', 'activeLook', 'otherLooks', 'instances', 'rows', 'snapshots'])
    assert.deepEqual(next[key], final[key])
  handHash = digest(hands)
  console.log(
    'PASS distinct hand previews, native Save As to a separate file, both looks and six portraits preserved',
  )
})
assert.notEqual(beforePid, afterPid)
assert.equal(digest(first), sourceHash)
assert.equal(digest(second), copyHash)
assert.ok(!readdirSync(files).some((f) => f.endsWith('.part')))
console.log(
  'PASS second installed process opened a Cyrillic file argument with a fresh profile: 2 outfits, changed layer count, name and 6 portraits, both files unchanged',
)

const handPid = await run(3, async ({ p, active }) => {
  assert.equal(await active.inputValue(), final.activeLook.id)
  assert.equal(await active.locator('option').count(), 2)
  await p.getByRole('button', { name: 'Кисти · ' + final.name, exact: true }).waitFor()
  await p.getByTitle('Меню проекта').click()
  await p.getByRole('banner').getByRole('button', { name: 'Манекен', exact: true }).click()
  await p
    .getByRole('dialog')
    .getByText(/Здесь выбран новый контур кистей/)
    .waitFor()
  await p.keyboard.press('Escape')
})
assert.notEqual(afterPid, handPid)
assert.equal(digest(first), sourceHash)
assert.equal(digest(second), copyHash)
assert.equal(digest(hands), handHash)
assert.ok(!readdirSync(files).some((f) => f.endsWith('.part')))
console.log(
  'PASS third empty profile reopened the hand copy with the new contour active; all three projects stayed intact',
)
