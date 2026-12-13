import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { withExtension, writeAtomic } from '../desktop/writer.ts'

test('Конвертация требует новое имя и не заменяет существующие файлы', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'clothmaker-copy-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const source = 'Ритм.CltMProj'
  const original = join(dir, source)
  const copy = join(dir, 'Копия.CltMProj')
  await writeFile(original, '2.0')
  const publish = (name: string) =>
    writeAtomic(withExtension(join(dir, name), '.CltMProj'), Buffer.from('2.1'), true, source)
  for (const name of ['Ритм', 'ритм.cltmproj', source]) await assert.rejects(publish(name), /другое имя/)
  await writeFile(join(dir, 'Другой.CltMProj'), 'важно')
  await assert.rejects(publish('Другой'), /уже существует/)
  assert.equal(await readFile(join(dir, 'Другой.CltMProj'), 'utf8'), 'важно')
  // A named project opened again has no active destination yet. Save As
  // must not allow replacing an older single-look file under any name.
  await assert.rejects(
    writeAtomic(original, Buffer.from('2.2'), true, undefined, true),
    /уже существует/,
  )
  await publish('Копия')
  assert.equal(await readFile(original, 'utf8'), '2.0')
  assert.equal(await readFile(copy, 'utf8'), '2.1')
  assert.equal((await readdir(dir)).length, 3)
  await writeAtomic(copy, Buffer.from('изменения'), true)
  assert.equal(await readFile(copy + '.bak', 'utf8'), '2.1')
})
