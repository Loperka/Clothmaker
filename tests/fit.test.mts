import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import type { BaseFile, BaseKey } from '../src/models.ts'
import { canonical } from '../src/geometry.ts'
import { compatible } from '../src/fit.ts'

const archives = (name: string) =>
  unzipSync(readFileSync(new URL('../src/data/' + name, import.meta.url)))
const baseFiles = archives('Forma.CltMBase')
const base: BaseFile = JSON.parse(new TextDecoder().decode(baseFiles['base.json']))
const pack: BaseKey = JSON.parse(new TextDecoder().decode(archives('Kontur.CltMLib')['manifest.json']))
const sha = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex')

test('Форма 01: маска новых кистей имеет свой отпечаток, прежний Контур подходит', () => {
  const { canvas, views, bodyMask } = base
  assert.equal(sha(baseFiles['blobs/' + bodyMask.hash + '.png']), bodyMask.hash)
  assert.equal(sha(canonical({ canvas, views, bodyMaskHash: bodyMask.hash })), base.layoutHash)
  assert.notEqual(base.layoutHash, pack.layoutHash)
  assert.ok(compatible(pack, base))
  assert.ok(compatible(base, pack))
})

test('Посадка не переносится на другую базу, неизвестный отпечаток или изменённые маски и опоры', () => {
  const baseId = 'c41ac9c1-32f8-4423-8efc-42846b248db3'
  assert.ok(!compatible({ ...pack, baseId }, { ...base, baseId }))
  assert.ok(!compatible(pack, { ...base, baseId }))
  assert.ok(!compatible(pack, { ...base, layoutHash: '0'.repeat(64) }))
  const other = { baseId, layoutHash: '1'.repeat(64) }
  assert.ok(compatible(other, { ...other }))
  const altered = structuredClone(base)
  altered.views.back.anchors.shoulders.x++
  assert.ok(!compatible(pack, altered))
  assert.ok(!compatible(pack, { ...base, bodyMask: base.line }))
  assert.ok(!compatible(pack, { ...base, handMask: base.bodyMask }))
})
