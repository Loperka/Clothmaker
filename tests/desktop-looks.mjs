// npm run build && node tests/desktop-looks.mjs (Windows, unpackaged Electron).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { button, open } from './projects.mjs'
import { replaceBehindVeil, runDesktop } from './desktop-session.mjs'

async function checkNamed({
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
  projectPath,
  read,
}) {
  const source = projectPath('Городской ритм')
  const occupied = projectPath('Другая работа')
  const copy = projectPath('Два образа')
  const active = p.locator('select[data-outfit]')
  const saveCopy = 'Сохранить копию 2.2'
  const wait = () => p.locator('.busy').waitFor({ state: 'hidden' })
  const info = (key) => readFileSync(join(profile, 'studio-v2', 'meta-' + key))
  const backups = async () => {
    await p.getByTitle('Меню проекта').click()
    await click('Резервные копии')
  }
  const reopenSource = async () => {
    await open(p, source)
    await wait()
    await button(p, 'Городской ритм').waitFor()
  }
  const release = async () => {
    await releaseDialog()
    await wait()
    await calls(1)
  }

  await click('Персонаж')
  await p.getByLabel('Имя', { exact: true }).fill('Лина')
  await click('Эмоции')
  await click('Заполнить пустые места эскизами')
  await p.getByText('6 из 6 портретов').waitFor()
  await click('К гардеробу')
  await backups()
  await p.locator('.dialog .pack h3').filter({ hasText: 'Городской ритм' }).first().waitFor()
  await p.keyboard.press('Escape')
  await select(source)
  await click('Сохранить')
  await toast('Проект сохранён')
  const old = await read(source)
  const before = readFileSync(source)
  assert.equal(old.formatVersion, '2.1')
  assert.equal(Object.keys(old.character.portraits).length, 6)
  writeFileSync(occupied, before, { flag: 'wx' })
  await click('Второй образ')
  for (const [file, text] of [
    [null, null],
    [source, 'другое имя'],
    [occupied, 'уже существует'],
  ]) {
    await select(file)
    await click(saveCopy)
    await opened()
    await wait()
    await calls(1)
    if (text) await toast(text)
    await button(p, saveCopy).waitFor()
    assert.ok(readFileSync(source).equals(before) && readFileSync(occupied).equals(before))
  }

  // Reset during the actual native dialog: the abandoned path must never be written.
  const abandoned = projectPath('Устаревший выбор')
  await select(abandoned, true)
  await click(saveCopy)
  await opened()
  await replaceBehindVeil(p)
  await release()
  await button(p, 'Новый проект').waitFor()
  assert.ok(!existsSync(abandoned))
  const fresh = projectPath('После смены')
  await select(fresh)
  await click('Сохранить')
  await toast('Проект сохранён')
  await calls(1)
  assert.equal((await read(fresh)).formatVersion, '2.1')

  // A late same-session edit does not send reset. The writer may finish;
  // the renderer must not adopt the path or call the edited source saved.
  await reopenSource()
  const late = projectPath('Запоздалая копия')
  await select(late, true)
  await click('Второй образ')
  await click(saveCopy)
  await opened()
  for (let i = 0; i < 24; i++) await p.keyboard.press('Tab')
  await p.keyboard.press('Enter')
  assert.equal(await p.locator('.layer[draggable=true]').count(), old.instances.length)
  await p.locator('.cardBody').first().dispatchEvent('click')
  await release()
  await toast('Во время записи проект изменился')
  await click('Отмена')
  await button(p, 'Городской ритм *').waitFor()
  const lateBytes = readFileSync(late)
  assert.equal((await read(late)).formatVersion, '2.2')
  const edited = projectPath('Правки исходника')
  await select(edited)
  await click('Сохранить')
  await toast('Проект сохранён')
  await calls(1)
  assert.equal((await read(edited)).formatVersion, '2.1')
  assert.equal((await read(edited)).instances.length, old.instances.length + 1)
  assert.ok(readFileSync(late).equals(lateBytes))
  console.log('PASS 2.2 cancellation, occupied names, native reset and renderer-only stale edit')

  // Include unsaved character changes in the new file without changing the source.
  await reopenSource()
  await click('Персонаж')
  await p.getByLabel('Имя', { exact: true }).fill('Ирина')
  await click('К гардеробу')
  await click('Второй образ')
  await select(copy)
  await click(saveCopy)
  await active.waitFor()
  await wait()
  await calls(1)
  const original = readFileSync(copy)
  const first = await read(copy)
  assert.equal(first.formatVersion, '2.2')
  assert.notEqual(first.projectId, old.projectId)
  assert.deepEqual(first.character, { ...old.character, firstName: 'Ирина' })
  assert.deepEqual(first.otherLooks[0].rows, old.rows)
  const history21 = info('history21')
  const oldSnapshot = JSON.parse(history21)[0]
  const oldBytes = info(oldSnapshot)

  await p.locator('.cardBody').first().click()
  await active.focus()
  await p.keyboard.press('Control+s')
  await toast('Проект сохранён')
  await calls(1)
  assert.ok(readFileSync(copy + '.bak').equals(original))
  const current = await read(copy)
  assert.equal(current.instances.length, old.instances.length + 1)
  assert.deepEqual(current.otherLooks, first.otherLooks)
  const after = readFileSync(copy)
  await select(source)
  await p.keyboard.press('Control+Shift+s')
  await toast('уже существует')
  await calls(1)
  assert.ok(readFileSync(source).equals(before))
  await reopenSource()
  await open(p, copy)
  await active.waitFor()
  assert.equal(await active.inputValue(), current.activeLook.id)
  await select(copy)
  await click('Сохранить')
  await toast('уже существует')
  await calls(1)
  assert.ok(readFileSync(copy).equals(after))
  console.log('PASS 2.1 bytes preserved, independent 2.2 garment, backup, protected Save As and reopen')

  await active.selectOption({ label: 'На каждый день' })
  await backups()
  const row = /Образов: 2 · На каждый день/
  await p.getByText(row).first().waitFor()
  await p.waitForFunction(async () => {
    const flag = await window.clothmakerAPI.load('meta-resume22')
    return flag && new TextDecoder().decode(flag) === 'true'
  })
  assert.ok(info('history21').equals(history21) && info(oldSnapshot).equals(oldBytes))
  assert.deepEqual(errors, [])
  // Exit without a clean close, then start a new Electron process in this same test profile.
  const next = await restart()
  const restored = projectPath('После восстановления')
  await button(next.p.locator('.dialog .pack').filter({ hasText: row }).first(), 'Восстановить').click()
  await next.select(restored)
  await next.click('Сохранить')
  await next.toast('Проект сохранён')
  await next.calls(1)
  const recovered = await read(restored)
  assert.equal(recovered.formatVersion, '2.2')
  assert.equal(recovered.activeLook.id, current.otherLooks[0].id)
  assert.deepEqual(recovered.instances, current.otherLooks[0].instances)
  assert.deepEqual(recovered.otherLooks[0].instances, current.instances)
  assert.deepEqual(recovered.character, current.character)
  assert.ok(info('history21').equals(history21) && info(oldSnapshot).equals(oldBytes))
  assert.ok(readFileSync(copy).equals(after) && readFileSync(source).equals(before))
  assert.ok(!readdirSync(files).some((name) => name.endsWith('.part')))
  assert.deepEqual(next.errors, [])
  console.log(
    'PASS new Electron process recovered the alternate look, both wardrobes and six portraits; 2.1 history intact',
  )

  // The optional hand contour also has to create a fresh protected target.
  const contour = projectPath('Кисти')
  const originalRecovery = readFileSync(restored)
  await next.p.getByTitle('Меню проекта').click()
  await button(next.p.getByRole('banner'), 'Манекен').click()
  for (const [file, warning] of [
    [null, null],
    [source, 'уже существует'],
    [contour, null],
  ]) {
    await next.select(file)
    await next.click('Сохранить копию с новым контуром кистей')
    await next.opened()
    await next.p.locator('.busy').waitFor({ state: 'hidden' })
    await next.calls(1)
    if (warning) await next.toast(warning)
    assert.ok(readFileSync(restored).equals(originalRecovery) && readFileSync(source).equals(before))
  }
  const freshHands = await read(contour)
  assert.equal(freshHands.base.version, '1.0.4')
  assert.notEqual(freshHands.projectId, recovered.projectId)
  assert.deepEqual(freshHands.otherLooks, recovered.otherLooks)
  assert.deepEqual(freshHands.character, recovered.character)
  const bytes = readFileSync(contour)
  await next.p.locator('.cardBody').first().click()
  await next.p.keyboard.press('Control+s')
  await next.toast('Проект сохранён')
  await next.calls(1)
  assert.ok(
    readFileSync(contour + '.bak').equals(bytes) && readFileSync(restored).equals(originalRecovery),
  )
  assert.deepEqual(next.errors, [])
  console.log('PASS separate hand copy: cancel, occupied target, new ID, inactive look and exact backup')
}

await runDesktop(checkNamed)
