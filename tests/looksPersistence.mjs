import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import JSZip from 'jszip'
import { button, isolated, open, save } from './projects.mjs'

const click = (p, label) => button(p, label).click()
const menu = async (p, label) => {
  await p.getByTitle('Меню проекта').click()
  await click(p, label)
}
const wait = (p) => p.locator('.busy').waitFor({ state: 'hidden' })

// Only the isolated test profile is changed. Preserve malformed bytes verbatim
// so a JSON decoding failure and a JSON value of the wrong shape are both tested.
const local = (p, key, value) =>
  p.evaluate(
    async ({ key, value }) => {
      const read = (op) =>
        new Promise((ok, fail) => {
          op.onsuccess = () => ok(op.result)
          op.onerror = () => fail(op.error)
        })
      const db = await read(indexedDB.open('ClothmakerStudio', 1))
      const tx = db.transaction('objects', value === undefined ? 'readonly' : 'readwrite')
      const done = new Promise((ok, fail) => {
        tx.oncomplete = ok
        tx.onabort = fail
      })
      const store = tx.objectStore('objects')
      if (value === null) store.delete(key)
      else if (value !== undefined) store.put(new TextEncoder().encode(value), key)
      const raw = await read(store.get(key))
      await done
      db.close()
      if (key.startsWith('object-')) return raw?.byteLength ?? 0
      return raw && new TextDecoder().decode(raw)
    },
    { key, value },
  )

// Reuse a PNG from the inactive look as a deferred catalog photo. Removing the
// local object cannot prevent an intact, portable archive from repairing it.
async function missingPhoto(p, source) {
  const img = source.doc.otherLooks[0].rows.find((r) => r.mask).mask
  const path = 'blobs/' + img.hash + '.png'
  const bytes = await source.zip.file(path).async('nodebuffer')
  const pack = await JSZip.loadAsync(readFileSync('src/data/Kontur.CltMLib'))
  const m = JSON.parse(await pack.file('manifest.json').async('text'))
  const item = m.items[0]
  item.name = 'Запасная куртка'
  item.id = randomUUID()
  item.photos = [{ id: randomUUID(), image: img, caption: 'Образец', material: 'Хлопок' }]
  m.items = [item]
  m.packId = randomUUID()
  pack.file(path, bytes)
  pack.file('manifest.json', JSON.stringify(m))
  await open(p, {
    name: 'Проба.CltMLib',
    mimeType: 'application/zip',
    buffer: await pack.generateAsync({ type: 'nodebuffer' }),
  })
  await p.locator('.cardBody').filter({ hasText: item.name }).waitFor()
  const key = 'object-' + img.hash
  assert.equal(await local(p, key), bytes.length)
  assert.equal(await local(p, key, null), 0)
  await p.reload()
  await p.locator('.cardBody').filter({ hasText: item.name }).waitFor()
  return { key, bytes, path }
}

export async function checkMixedRecovery(browser, url, source) {
  const p = await isolated(browser, url)
  p.on('dialog', (d) => d.accept())
  const photo = await missingPhoto(p, source)
  const names = { 21: 'Примерка', 22: 'Два варианта' }
  const snapshots = p.locator('.dialog .pack h3')
  for (const version of ['21', '22']) {
    if (version === '22') {
      await open(p, source.file)
      await p.locator('select[data-outfit]').waitFor()
    }
    await menu(p, 'Переименовать')
    await p.getByRole('dialog').getByRole('textbox').fill(names[version])
    await click(p, 'Готово')
    await menu(p, 'Резервные копии')
    await snapshots.filter({ hasText: names[version] }).first().waitFor()
    await p.keyboard.press('Escape')
  }
  assert.equal(await local(p, photo.key), photo.bytes.length)
  const history = {},
    original = {}
  for (const v of ['21', '22']) {
    history[v] = await local(p, 'meta-history' + v)
    const key = 'meta-' + JSON.parse(history[v])[0]
    original[key] = await local(p, key)
    assert.equal(await local(p, 'meta-resume' + v), 'true')
  }
  for (const [field, v, bad] of [
    ['history', '21', '{'],
    ['history', '22', '{'],
    ['history', '22', 'null'],
    ['history', '21', history['22']],
    ['resume', '21', '{'],
    ['resume', '22', '{'],
    ['resume', '21', '"false"'],
    ['resume', '22', 'null'],
  ]) {
    const key = 'meta-' + field + v
    const other = v === '21' ? '22' : '21'
    const onlyOther = field === 'history'
    const expected = onlyOther ? [names[other]] : Object.values(names).sort()
    if (!onlyOther) await local(p, 'meta-resume' + other, 'false')
    await local(p, key, bad)
    await p.reload()
    await p
      .locator('.toast')
      .filter({ hasText: v === '21' ? '2.1' : '2.2' })
      .waitFor()
    await snapshots.first().waitFor()
    assert.deepEqual((await snapshots.allTextContents()).sort(), expected)
    await p.keyboard.press('Escape')
    await menu(p, 'Резервные копии')
    assert.deepEqual((await snapshots.allTextContents()).sort(), expected)
    assert.equal(await local(p, key), bad)
    assert.equal(await local(p, 'meta-history' + other), history[other])
    await local(p, key, onlyOther ? history[v] : 'true')
    if (!onlyOther) await local(p, 'meta-resume' + other, 'true')
  }
  for (const [key, bytes] of Object.entries(original)) assert.equal(await local(p, key), bytes)
  await p.reload()
  await snapshots.first().waitFor()
  assert.deepEqual((await snapshots.allTextContents()).sort(), Object.values(names).sort())
  await click(p.locator('.dialog .pack').filter({ hasText: names['22'] }), 'Восстановить')
  const restored = await save(p)
  assert.deepEqual(restored.doc.otherLooks, source.doc.otherLooks)
  assert.ok((await restored.zip.file(photo.path).async('nodebuffer')).equals(photo.bytes))
  await p.close()
  console.log(
    'PASS смешанные автокопии: испорченные списки и флаги, ручное восстановление и пропавший ресурс неактивного образа',
  )
}

export async function checkDelayedSave(browser, url) {
  const p = await isolated(browser, url, () => {
    window.writes = []
    window.closedDirty = []
    window.clothmakerAPI = {
      load: async () => null,
      put: async () => {},
      forget: async () => {},
      ready: async () => {},
      dirty: async (flag) => {
        window.isDirty = flag
      },
      reset: async () => {
        window.target = ''
      },
      onOpen: () => {},
      onClose: (cb) => {
        window.tryClose = cb
      },
      close: () => window.closedDirty.push(window.isDirty),
      save: async (name, bytes, reuse, copyOf, createOnly) => {
        const dest = reuse && !copyOf && window.target ? window.target : 'выбор-' + window.writes.length
        const format = new TextDecoder()
          .decode(bytes.slice(0, 512))
          .match(/"formatVersion":"([\d.]+)"/)?.[1]
        window.writes.push({ dest, format, reuse, createOnly })
        if (window.hold)
          await new Promise((ok) => {
            window.release = ok
          })
        window.target = dest
        return true
      },
    }
  })
  const modal = p.getByRole('dialog')
  const delayed = async (label, stale) => {
    const layers = p.locator('.layer[draggable=true]')
    const before = await layers.count()
    await p.evaluate(() => {
      window.hold = true
      window.release = null
    })
    await click(modal, label)
    await p.waitForFunction(() => !!window.release)
    for (let n = 0; n < 24; n++) await p.keyboard.press('Tab')
    await p.keyboard.press('Enter')
    assert.equal(await layers.count(), before)
    assert.equal(await p.evaluate(() => document.activeElement === document.body), true)
    // An asynchronously delivered change must be rejected even if the UI
    // barrier works. Dispatch directly, without genuine keyboard/pointer input.
    if (stale) {
      await p.locator('.cardBody').first().dispatchEvent('click')
      assert.equal(await layers.count(), before + 1)
    }
    await p.evaluate(() => {
      window.hold = false
      window.release()
    })
    await wait(p)
    if (stale) {
      await p.getByText(/Во время записи проект изменился/).waitFor()
      assert.deepEqual(await p.evaluate(() => [window.target, window.isDirty, window.closedDirty]), [
        '',
        true,
        [],
      ])
    }
  }

  await click(p, 'Сохранить')
  await wait(p)
  await click(p, 'Второй образ')
  await delayed('Сохранить копию 2.2', true)
  await click(modal, 'Отмена')
  await click(p, 'Сохранить')
  await wait(p)
  const [, copy, source] = await p.evaluate(() => window.writes)
  assert.equal(copy.format, '2.2')
  assert.equal(source.format, '2.1')
  assert.notEqual(source.dest, copy.dest)
  assert.equal(source.reuse, false)

  await click(p, 'Второй образ')
  await delayed('Сохранить копию 2.2', false)
  await p.locator('select[data-outfit]').press('ArrowDown')
  await p.evaluate(() => window.tryClose())
  await delayed('Сохранить', true)
  await delayed('Сохранить', false)
  const { writes, closed } = await p.evaluate(() => ({
    writes: window.writes,
    closed: window.closedDirty,
  }))
  assert.deepEqual(closed, [false])
  assert.equal(writes[3].dest, writes[4].dest)
  assert.notEqual(writes[4].dest, writes[5].dest)
  assert.equal(writes[5].createOnly, true)
  await p.close()
  console.log(
    'PASS отложенная запись: блокировка клавиатуры, смена цели и запрет закрытия изменённого проекта',
  )
}
