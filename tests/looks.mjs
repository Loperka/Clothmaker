import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import { button, isolated, open, pick, save } from './projects.mjs'
import { checkHandCopy } from './handCopy.mjs'
import { checkCompareLooks } from './compareLooks.mjs'
import { checkDelayedSave, checkMixedRecovery } from './looksPersistence.mjs'

const click = (p, l) => button(p, l).click()
const field = (p, l) => p.getByLabel(l, { exact: true })
const active = (p) => field(p, 'Текущий образ')
const choose = (p, label) => active(p).selectOption({ label })
const first = 'День',
  second = 'Вечер'
const sha = (b) => createHash('sha256').update(b).digest('hex')
const layer = (p, name) => p.locator('.layer').filter({ hasText: name })
const appName = 'Два костюма'

async function oldHtml(path, folder, name) {
  const zip = await JSZip.loadAsync(readFileSync(path), { checkCRC32: true })
  const html = join(folder, name + '.html')
  writeFileSync(html, await zip.file('Clothmaker.html').async('nodebuffer'))
  return pathToFileURL(html).href
}

async function makeSource(p) {
  await p.getByTitle('Меню проекта').click()
  await click(p, 'Переименовать')
  await p.getByRole('dialog').getByRole('textbox').fill(appName)
  await click(p, 'Готово')
  await click(p, 'Персонаж')
  await field(p, 'Имя').fill('Лина')
  await field(p, 'Фамилия').fill('Орлова')
  await click(p, 'Внешность')
  await field(p, 'Внешность').fill('Смуглая, с веснушками')
  await click(p, 'Характер')
  await field(p, 'Черты характера').fill('Любопытная')
  await click(p, 'Эмоции')
  await click(p, 'Эскиз: Восторг')
  await p.getByText('1 из 6 портретов').waitFor()
  await click(p, 'Заполнить пустые места эскизами')
  await p.getByText('6 из 6 портретов').waitFor()
  await click(p, 'К гардеробу')
  const src = await save(p)
  assert.equal(src.doc.formatVersion, '2.1')
  await p.close()
  return src
}

async function createCopy(p) {
  await click(p, 'Второй образ')
  await field(p, 'Текущий образ').fill(first)
  const name = field(p, 'Название копии образа')
  await name.fill('  ДЕНЬ ')
  assert.ok(await button(p, 'Скачать копию 2.2').isDisabled())
  await name.fill(second)
  const [dl] = await Promise.all([p.waitForEvent('download'), click(p, 'Скачать копию 2.2')])
  const file = {
    name: dl.suggestedFilename(),
    buffer: readFileSync(await dl.path()),
    mimeType: 'application/zip',
  }
  const zip = await JSZip.loadAsync(file.buffer, { checkCRC32: true })
  const doc = JSON.parse(await zip.file('project.json').async('text'))
  assert.equal(doc.formatVersion, '2.2')
  assert.equal(doc.activeLook.name, second)
  assert.equal(doc.otherLooks[0].name, first)
  await button(p, 'Копия скачана · открыть').waitFor()
  return { file, zip, doc }
}

async function png(p, label) {
  await click(p, 'Экспорт')
  await field(p, 'Что экспортировать').selectOption('look')
  await p.getByRole('dialog').locator('.row select').first().selectOption('all')
  const [dl] = await Promise.all([p.waitForEvent('download'), click(p, 'Сохранить PNG')])
  if (label) assert.ok(dl.suggestedFilename().includes(label))
  return sha(readFileSync(await dl.path()))
}

async function checkShortExport(p) {
  const size = p.viewportSize()
  await p.setViewportSize({ width: 930, height: 600 })
  await click(p, 'Экспорт')
  const dialog = p.getByRole('dialog')
  for (const kind of ['look', 'clothes', 'mood', 'character']) {
    await field(p, 'Что экспортировать').selectOption(kind)
    await p.waitForFunction(
      () =>
        document.querySelector('.dialog .preview canvas')?.width > 300 &&
        !document.querySelector('.dialog button.primary')?.disabled,
    )
    const action = await button(dialog, 'Сохранить PNG').boundingBox()
    const shell = await dialog.boundingBox()
    assert.ok(action.y + action.height <= shell.y + shell.height - 4, 'Скрыта кнопка экспорта: ' + kind)
    const clip = await dialog.locator('.preview canvas').evaluate((c) => {
      const area = c.closest('.inside')
      return c.clientHeight > c.parentElement.clientHeight || area.scrollHeight > area.clientHeight
    })
    assert.equal(clip, false, 'Не помещается предпросмотр: ' + kind)
  }
  await p.keyboard.press('Escape')
  if (size) await p.setViewportSize(size)
}

async function mutate(p) {
  await click(p, 'Анфас')
  await layer(p, 'Брюки карго').dragTo(layer(p, 'Бомбер'))
  await layer(p, 'Бомбер').locator('.layerName').click()
  await click(p, 'Все ракурсы вещи')
  const x = p.locator('.props .field input').first()
  await x.fill('29')
  await x.blur()
  const color = field(p, 'HEX')
  await color.fill('#19C48B')
  await color.press('Enter')
  await p.getByText('Маска перекрытия', { exact: true }).click()
  await click(p.locator('.props'), 'Скрыть')
  const box = await p.locator('.paper').boundingBox()
  await p.mouse.click(box.x + box.width / 2, box.y + box.height * 0.28)
  await p.locator('.busy').waitFor({ state: 'hidden' })
  await click(p, 'Персонаж')
  await field(p, 'Имя').fill('Лика')
  await click(p, 'К гардеробу')
}

async function checkBad(browser, url, source) {
  const p = await isolated(browser, url)
  for (const [label, edit, message] of [
    [
      'маска',
      (d) => (d.otherLooks[0].rows.find((r) => r.kind === 'part').mask = d.base.bodyMask),
      /Размер изображения/,
    ],
    ['экземпляр', (d) => (d.otherLooks[0].instances[0].snapshotId = d.snapshots[0].id)],
    ['дубль ID', (d) => (d.otherLooks[0].id = d.activeLook.id)],
    ['дубль названия', (d) => (d.otherLooks[0].name = d.activeLook.name.toUpperCase())],
    ['порядок', (d) => d.otherLooks[0].rows.pop()],
    ['опора', (d) => (d.otherLooks[0].snapshots[0].from.layoutHash = '0'.repeat(64))],
    ['подмена версии', (d) => (d.formatVersion = '2.1'), /Некорректное описание проекта/],
  ]) {
    const z = await JSZip.loadAsync(source.buffer)
    const doc = JSON.parse(await z.file('project.json').async('text'))
    edit(doc)
    z.file('project.json', JSON.stringify(doc))
    await open(p, { ...source, buffer: await z.generateAsync({ type: 'nodebuffer' }) })
    await p
      .getByText(message ?? 'Несогласованные данные документа', { exact: true })
      .waitFor()
      .catch((e) => {
        throw Error(label + ': ' + e.message)
      })
    await button(p, 'Городской ритм').waitFor()
    await p.reload()
    await button(p, 'Городской ритм').waitFor()
  }
  const missing = await JSZip.loadAsync(source.buffer)
  const doc = JSON.parse(await missing.file('project.json').async('text'))
  const hash = doc.otherLooks[0].rows.find((r) => r.mask).mask.hash
  missing.remove('blobs/' + hash + '.png')
  await open(p, { ...source, buffer: await missing.generateAsync({ type: 'nodebuffer' }) })
  await p.getByText('Повреждён или отсутствует ресурс ' + hash.slice(0, 8), { exact: true }).waitFor()
  await button(p, 'Городской ритм').waitFor()
  await p.close()
}

async function checkBase(p) {
  // Удаляем одежду только из активного образа. Пустая сцена не даёт
  // разрешения сбросить соседний непустой образ при смене манекена.
  for (let i = 0; i < 4; i++) {
    await p.locator('.layer[draggable=true] .layerName').first().click()
    await p.keyboard.press('Delete')
  }
  const empty = await save(p)
  assert.equal(empty.doc.instances.length, 0)
  assert.equal(empty.doc.otherLooks[0].instances.length, 4)
  await p.getByTitle('Меню проекта').click()
  await click(p.getByRole('banner'), 'Манекен')
  await pick(p, 'Загрузить свой рисунок', 'artist/Forma-01.png')
  await click(p, 'Применить базу')
  await p.getByText(/Для другого манекена создайте новый проект/).waitFor()
  await p.getByTitle('Закрыть', { exact: true }).click()
  const after = await save(p)
  assert.deepEqual(after.doc.base, empty.doc.base)
  assert.deepEqual(after.doc.otherLooks, empty.doc.otherLooks)
  assert.deepEqual(after.doc.character, empty.doc.character)
}

async function checkRecovery(openDemo, file) {
  const p = await openDemo()
  await open(p, file)
  await active(p).waitFor()
  await click(p, 'Настроить образы')
  const name = 'Поездка'
  await field(p, 'Название копии образа').fill(name)
  await click(p, 'Создать ещё один образ')
  await p.getByRole('dialog').waitFor({ state: 'hidden' })
  await p.getByTitle('Отменить (Ctrl Z)').click()
  assert.equal(await active(p).locator('option').count(), 2)
  await p.getByTitle('Повторить (Ctrl Y)').click()
  assert.equal(await active(p).locator('option').count(), 3)
  const expected = await save(p)
  await p.getByTitle('Меню проекта').click()
  await click(p, 'Резервные копии')
  await p
    .getByText(/Образов: 3 · Поездка/)
    .first()
    .waitFor()
  // Имитируем ещё один снимок с повреждением только неактивного образа.
  // Редактор должен предложить предыдущий исправный, а не терять все варианты.
  const isolatedKeys = await p.evaluate(async () => {
    const read = (req) =>
      new Promise((resolve, reject) => {
        req.onsuccess = () => resolve(req.result)
        req.onerror = () => reject(req.error)
      })
    const db = await read(indexedDB.open('ClothmakerStudio', 1))
    const tx = db.transaction('objects', 'readwrite')
    const o = tx.objectStore('objects')
    const parse = (b) => JSON.parse(new TextDecoder().decode(b))
    const encode = (obj) => new TextEncoder().encode(JSON.stringify(obj))
    const ids = parse(await read(o.get('meta-history22')))
    const separate = ids.every((k) => k.startsWith('cs22-')) && !(await read(o.get('meta-history21')))
    const bad = parse(await read(o.get('meta-' + ids[0])))
    bad.doc.name = 'Битый образ'
    bad.doc.otherLooks[0].rows.find((r) => r.kind === 'part').mask = bad.doc.base.bodyMask
    await read(o.put(encode(bad), 'meta-cs22-bad'))
    await read(o.put(encode(['cs22-bad', ...ids]), 'meta-history22'))
    await read(o.put(encode(true), 'meta-resume22'))
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onabort = reject
    })
    db.close()
    return separate
  })
  assert.ok(isolatedKeys)
  p.once('dialog', (d) => d.accept())
  await p.reload()
  await p.getByText('Одна из резервных копий повреждена').waitFor()
  await button(p, 'Восстановить').first().waitFor()
  assert.equal(await p.getByText('Битый образ').count(), 0)
  await button(p, 'Восстановить').first().click()
  await active(p).waitFor()
  const restored = await save(p)
  for (const key of [
    'character',
    'activeLook',
    'otherLooks',
    'snapshots',
    'rows',
    'instances',
    'projectId',
  ])
    assert.deepEqual(restored.doc[key], expected.doc[key])
  await p.close()
  console.log('PASS отдельная история 2.2, третий образ и восстановление с пропуском повреждённой копии')
}

async function checkDesktopCopy(browser, url, path) {
  const p = await isolated(browser, url, () => {
    window.calls = []
    window.resets = 0
    window.clothmakerAPI = {
      load: async () => null,
      put: async () => {},
      forget: async () => {},
      dirty: () => {},
      ready: () => {},
      reset: () => window.resets++,
      onOpen: () => {},
      onClose: () => {},
      save: async (name, bytes, reuse, copyOf, createOnly) => {
        window.calls.push({ name, reuse, copyOf, createOnly })
        if (window.calls.length === 1) return false
        if (window.calls.length === 2) throw Error('Не удалось создать файл копии')
        return true
      },
    }
  })
  await open(p, path)
  await button(p, appName).waitFor()
  await click(p, 'Второй образ')
  const start = await p.evaluate(() => window.resets)
  for (let n = 1; n <= 3; n++) {
    await click(p, 'Сохранить копию 2.2')
    await p.waitForFunction((n) => window.calls.length === n, n)
    await p.locator('.busy').waitFor({ state: 'hidden' })
    if (n < 3) {
      await button(p, appName).waitFor()
      assert.equal(await active(p).evaluate((el) => el.tagName), 'INPUT')
    }
    if (n === 2) await p.getByText('Не удалось создать файл копии').waitFor()
  }
  await active(p).locator('option').first().waitFor({ state: 'attached' })
  assert.equal(await p.evaluate(() => window.resets), start)
  await click(p, 'Сохранить')
  await p.waitForFunction(() => window.calls.length === 4)
  const calls = await p.evaluate(() => window.calls)
  for (const c of calls.slice(0, 3)) {
    assert.equal(c.copyOf, 'Исходный 2.1.CltMProj')
    assert.notEqual(c.name, c.copyOf)
    assert.equal(c.reuse, false)
    assert.equal(c.createOnly, true)
  }
  assert.ok(calls[3].reuse && calls[3].createOnly && !calls[3].copyOf)
  await p.close()
  console.log(
    'PASS имитация Electron: отмена и ошибка создания 2.2 оставили 2.1 активным; повтор сохраняет только новую копию',
  )
}

export async function checkLooks(openDemo, browser, url, dir) {
  const prior = process.env.CLOTHMAKER_LEGACY21_ZIP
  const url21 = prior ? await oldHtml(prior, dir, 'Студия 2.1') : url
  const src = await makeSource(await isolated(browser, url21))
  const path = join(dir, 'Исходный 2.1.CltMProj')
  writeFileSync(path, src.file.buffer)
  const p = await openDemo()
  await open(p, path)
  await button(p, appName).waitFor()
  const original = await png(p)
  await createCopy(p)
  await click(p, 'Остаться в исходном')
  assert.equal((await save(p)).doc.projectId, src.doc.projectId)
  const named = await createCopy(p)
  assert.notEqual(named.doc.projectId, src.doc.projectId)
  assert.deepEqual(named.doc.character, src.doc.character)
  assert.deepEqual(named.doc.otherLooks[0].instances, src.doc.instances)
  assert.ok(readFileSync(path).equals(src.file.buffer))
  assert.notEqual(named.file.name, src.file.name)
  const blobs = (z) =>
    Object.keys(z.files)
      .filter((s) => s.startsWith('blobs/'))
      .sort()
  assert.deepEqual(blobs(named.zip), blobs(src.zip))
  await click(p, 'Копия скачана · открыть')
  await active(p).waitFor()
  await click(p, 'Справка')
  await p
    .getByRole('dialog')
    .getByText(/Открыть файл \/ Новый проект/)
    .waitFor()
  await p.keyboard.press('Escape')
  await checkShortExport(p)
  await click(p, 'Настроить образы')
  await click(p, 'Переименовать')
  await field(p.getByRole('dialog'), 'Текущий образ').fill('Щ'.repeat(36))
  await click(p, 'Переименовать образ')
  await checkShortExport(p)
  await p.getByTitle('Отменить (Ctrl Z)').click()
  assert.equal(await active(p).locator('option:checked').innerText(), second)
  assert.equal(await png(p, second), original)
  await mutate(p)
  const changed = await png(p, second)
  assert.notEqual(changed, original)
  const b = await save(p)
  assert.equal(b.doc.instances[0].transforms.front.dx, 29)
  assert.equal(b.doc.instances[0].transforms.back.dx, 0)
  assert.ok(Object.values(b.doc.instances[0].colors).includes('#19C48B'))
  assert.ok(b.doc.rows.some((r) => r.mask))
  assert.deepEqual(b.doc.otherLooks[0].rows, src.doc.rows)
  assert.deepEqual(b.doc.otherLooks[0].instances, src.doc.instances)
  await active(p).press('ArrowDown')
  assert.equal(await active(p).inputValue(), b.doc.otherLooks[0].id)
  assert.equal(await button(p, 'Файл скачан').count(), 0)
  await p.keyboard.press('Control+z')
  assert.equal(await active(p).inputValue(), b.doc.activeLook.id)
  await p.keyboard.press('Control+y')
  assert.equal(await active(p).inputValue(), b.doc.otherLooks[0].id)
  for (const key of ['Control+s', 'Control+Shift+s']) {
    assert.ok(await active(p).evaluate((el) => document.activeElement === el))
    const [download] = await Promise.all([p.waitForEvent('download'), p.keyboard.press(key)])
    assert.match(download.suggestedFilename(), /\.CltMProj$/)
    const zip = await JSZip.loadAsync(readFileSync(await download.path()), { checkCRC32: true })
    const doc = JSON.parse(await zip.file('project.json').async('text'))
    assert.equal(doc.activeLook.name, first)
    assert.equal(doc.formatVersion, '2.2')
    await p.locator('.busy').waitFor({ state: 'hidden' })
  }
  assert.equal(await png(p, first), original)
  const a = await save(p)
  assert.equal(a.doc.character.firstName, 'Лика')
  assert.deepEqual(a.doc.character.portraits, src.doc.character.portraits)
  assert.deepEqual(a.doc.otherLooks[0].rows, b.doc.rows)
  await p.close()
  const fresh = await openDemo()
  await open(fresh, a.file)
  await active(fresh).waitFor()
  assert.equal(await active(fresh).inputValue(), a.doc.activeLook.id)
  assert.equal(await png(fresh, first), original)
  await choose(fresh, second)
  assert.equal(await png(fresh, second), changed)
  const reopened = await save(fresh)
  for (const key of ['character', 'rows', 'instances', 'snapshots', 'otherLooks', 'projectId'])
    assert.deepEqual(reopened.doc[key], b.doc[key])
  await checkBase(fresh)
  await fresh.close()
  await checkCompareLooks(openDemo, a.file, [original, changed])
  await checkHandCopy(openDemo, src, a)
  await checkBad(browser, url, a.file)
  await checkRecovery(openDemo, a.file)
  await checkDesktopCopy(browser, url, path)
  await checkDelayedSave(browser, url)
  await checkMixedRecovery(browser, url, a)
  if (process.env.CLOTHMAKER_LEGACY_ZIP) {
    const legacy = await isolated(
      browser,
      await oldHtml(process.env.CLOTHMAKER_LEGACY_ZIP, dir, 'Студия 2.0'),
    )
    await open(legacy, a.file)
    await legacy.getByText(/Версия формата не поддерживается/).waitFor()
    await button(legacy, 'Городской ритм').waitFor()
    await legacy.close()
    console.log('PASS исходная бета 2.0 отклонила проект с несколькими образами')
  }
  if (prior) {
    const old = await isolated(browser, url21)
    await open(old, a.file)
    await old.getByText('Поддерживаются проекты версий 2.0 и 2.1', { exact: true }).waitFor()
    await button(old, 'Городской ритм').waitFor()
    await old.close()
    console.log('PASS прежняя студия 2.1 отклонила 2.2 и оставила открытый проект без замены')
  }
  console.log(
    'PASS отдельная копия 2.2, два образа, общая карточка, маска и порядок, перенос, несовместимая база и некорректные данные',
  )
}
