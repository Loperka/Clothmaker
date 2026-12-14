import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { unzipSync } from 'fflate'
import type { BaseFile, BaseKey } from '../src/models.ts'
import { canonical } from '../src/geometry.ts'
import { compatible, roundedHands } from '../src/fit.ts'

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

test('Округлый край большого пальца: отдельная маска, те же опоры и старые костюмы', () => {
  const files = archives('Forma-01-Rounded.CltMBase')
  const variant: BaseFile = JSON.parse(new TextDecoder().decode(files['base.json']))
  const { canvas, views, bodyMask } = variant
  assert.equal(base.version, '1.0.3')
  assert.equal(variant.version, '1.0.4')
  assert.deepEqual(canvas, base.canvas)
  assert.deepEqual(views, base.views)
  assert.deepEqual(variant.handMask, base.handMask)
  for (const ref of [bodyMask, variant.line, variant.handMask!])
    assert.equal(sha(files['blobs/' + ref.hash + '.png']), ref.hash)
  assert.equal(sha(canonical({ canvas, views, bodyMaskHash: bodyMask.hash })), variant.layoutHash)
  assert.notEqual(bodyMask.hash, base.bodyMask.hash)
  assert.notEqual(variant.layoutHash, base.layoutHash)
  for (const previous of [base, pack]) {
    assert.ok(compatible(previous, variant))
    assert.ok(compatible(variant, previous))
  }
  assert.ok(!roundedHands(base))
  assert.ok(roundedHands(variant))
  assert.ok(roundedHands({ ...variant, version: 'другое название' }))
  const moved = structuredClone(variant)
  moved.views.back.anchors.hips.x++
  for (const modified of [
    moved,
    { ...variant, baseId: 'c41ac9c1-32f8-4423-8efc-42846b248db3' },
    { ...variant, bodyMask: base.bodyMask },
    { ...variant, handMask: base.line },
    { ...variant, layoutHash: '0'.repeat(64) },
  ]) {
    assert.ok(!roundedHands(modified))
    assert.ok(!compatible(base, modified))
    assert.ok(!compatible(modified, pack))
  }
})
