import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { button, open, save } from './projects.mjs'

const coat = 'Куртка с образцами'
const project = 'После ремонта'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')

// Три разных фото в одной вещи: контрольное, пропавшее и повреждённое.
// Ни одно из них нельзя восстановить из встроенной библиотеки.
async function library(p) {
  const zip = await JSZip.loadAsync(readFileSync('src/data/Kontur.CltMLib'))
  const manifest = JSON.parse(await zip.file('manifest.json').async('text'))
  const item = manifest.items[0]
  manifest.packId = randomUUID()
  manifest.items = [item]
  item.id = randomUUID()
  item.name = coat
  const samples = await p.evaluate(() =>
    ['#456789', '#ABC123', '#9581AA'].map((color) => {
      const c = document.createElement('canvas')
      c.width = c.height = 24
      const g = c.getContext('2d')
      g.fillStyle = color
      g.fillRect(0, 0, c.width, c.height)
      return c.toDataURL().split(',')[1]
    }),
  )
  const hashes = []
  item.photos = samples.map((data) => {
    const bytes = Buffer.from(data, 'base64')
    const hash = digest(bytes)
    hashes.push(hash)
    zip.file('blobs/' + hash + '.png', bytes, { createFolders: false })
    return { id: randomUUID(), image: { hash, mime: 'image/png' }, caption: '', material: '' }
  })
  zip.file('manifest.json', JSON.stringify(manifest))
  const buffer = await zip.generateAsync({ type: 'nodebuffer' })
  return { hashes, file: { name: 'Ткани.CltMLib', buffer, mimeType: 'application/zip' } }
}

async function localHashes(p, hashes, damage = false) {
  const stored = await p.evaluate(
    async ({ hashes, damage }) => {
      const read = (req) =>
        new Promise((ok, no) => {
          req.onsuccess = () => ok(req.result)
          req.onerror = () => no(req.error)
        })
      const db = await read(indexedDB.open('ClothmakerStudio'))
      const tx = db.transaction('objects', damage ? 'readwrite' : 'readonly')
      const store = tx.objectStore('objects')
      const keys = hashes.map((hash) => 'object-' + hash)
      if (damage) {
        store.delete(keys[1])
        const bad = await read(store.get(keys[2]))
        bad[bad.length - 1] ^= 1
        store.put(bad, keys[2])
      }
      const values = await Promise.all(keys.map((key) => read(store.get(key))))
      await new Promise((ok, no) => {
        tx.oncomplete = ok
        tx.onabort = () => no(tx.error)
      })
      db.close()
      return values.map((value) => (value ? Array.from(value) : null))
    },
    { hashes, damage },
  )
  return stored.map((bytes) => bytes && digest(Buffer.from(bytes)))
}

export async function checkCatalogRecovery(openDemo) {
  const original = await openDemo()
  const { file, hashes } = await library(original)
  await open(original, file)
  await original.locator('.cardBody').filter({ hasText: coat }).click()
  const portable = await save(original)
  assert.equal(portable.doc.formatVersion, '2.1')
  await original.close()

  const p = await openDemo()
  await open(p, file)
  await p.locator('.cardBody').filter({ hasText: coat }).waitFor()
  assert.deepEqual(await localHashes(p, hashes), hashes)
  const damaged = await localHashes(p, hashes, true)
  assert.equal(damaged[0], hashes[0])
  assert.equal(damaged[1], null)
  assert.ok(damaged[2] && damaged[2] !== hashes[2])
  await p.reload()
  await open(p, portable.file)
  await p.locator('.layerName').filter({ hasText: coat }).waitFor()
  await p.getByTitle('Меню проекта').click()
  await button(p, 'Переименовать').click()
  await p.getByRole('dialog').getByRole('textbox').fill(project)
  await button(p, 'Готово').click()
  await p.getByTitle('Меню проекта').click()
  await button(p, 'Резервные копии').click()
  await p.getByRole('heading', { name: project, exact: true }).waitFor()
  assert.deepEqual(await localHashes(p, hashes), hashes)

  p.once('dialog', (d) => d.accept())
  await p.reload()
  await button(p, 'Восстановить').click()
  await button(p, project + ' *').waitFor()
  const recovered = await save(p)
  assert.equal(recovered.doc.formatVersion, '2.1')
  assert.equal(recovered.doc.name, project)
  for (const key of ['projectId', 'character', 'instances', 'rows', 'snapshots'])
    assert.deepEqual(recovered.doc[key], portable.doc[key])
  for (const hash of hashes) {
    const path = 'blobs/' + hash + '.png'
    for (const z of [portable.zip, recovered.zip])
      assert.equal(digest(await z.file(path).async('nodebuffer')), hash)
  }
  await p.close()
  console.log('PASS переносимый проект вернул в автокопию пропавшее и повреждённое фото')
}
