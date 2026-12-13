// npm run build && node tests/desktop-save.mjs (Windows, unpackaged Electron).
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import assert from 'node:assert/strict'
import JSZip from 'jszip'
import { button, open } from './projects.mjs'
import { replaceBehindVeil, runDesktop } from './desktop-session.mjs'

async function checkSingle({
  p,
  click,
  toast,
  select,
  calls,
  opened,
  releaseDialog,
  errors,
  profile,
  files,
  projectPath,
  read,
}) {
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
    await replaceBehindVeil(p)
    if (phase === 0) await p.evaluate(() => window.releasePack())
    else await releaseDialog()
    await p.locator('.busy').waitFor({ state: 'hidden' })
    await calls(phase)
    assert.ok(readFileSync(occupied).equals(before), 'Late Save As changed the old target')
    assert.equal(await p.getByText('Проект сохранён', { exact: true }).count(), 0)
    await select(output)
    await click('Сохранить')
    await toast('Проект сохранён')
    await calls(1)
    assert.equal((await read(output)).name, 'Новый проект')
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
  assert.equal((await read(after)).name, 'Новый проект')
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
}

await runDesktop(checkSingle)
