import { test } from 'node:test'
import assert from 'node:assert/strict'
import { produce } from 'immer'
import { readFileSync } from 'node:fs'
import { unzipSync } from 'fflate'
import {
  activate,
  asNamedCopy,
  duplicateScene,
  exportName,
  lookList,
  normalizedName,
} from '../src/looks.ts'
import type { SingleProject } from '../src/models.ts'

const raw = (path: string, key: string) =>
  JSON.parse(
    new TextDecoder().decode(
      unzipSync(readFileSync(new URL('../src/data/' + path, import.meta.url)))[key],
    ),
  )
const base = raw('Forma.CltMBase', 'base.json')
const { items, preview, kind, formatVersion, ...from } = raw('Kontur.CltMLib', 'manifest.json')
const front = items[0].views.front
const part = front.parts[0]
const item = { ...items[0], views: { front: { ...front, parts: [part] } } }
const mask = part.art.line ?? part.art.image
const id = () => crypto.randomUUID()
const snapshotId = id(),
  instanceId = id()
const doc: SingleProject = {
  kind: 'project',
  formatVersion: '2.1',
  name: 'Проект',
  projectId: id(),
  base,
  preview,
  savedAt: '2026-01-01',
  character: {
    firstName: 'Марта',
    familyName: 'Рэй',
    notes: 'профиль',
    appearance: 'цвет',
    traits: 'черты',
    motivation: 'цель',
    fear: 'страх',
    stress: 'стресс',
    contradiction: 'привычка',
    portraits: { joy: preview },
  },
  snapshots: [{ id: snapshotId, item, from }],
  instances: [
    {
      id: instanceId,
      snapshotId,
      colors: { [item.zones[0].id]: '#123456' },
      visible: true,
      opacity: 0.8,
      linked: false,
      lockAspect: true,
      locked: false,
      transforms: {
        front: { dx: 9, dy: -4, scaleX: 1, scaleY: 2, flipX: true, flipY: false, rotation: 18 },
      },
      hsl: { hue: -15, saturation: 80, lightness: 91 },
    },
  ],
  rows: [
    { kind: 'body', locked: true, visible: true },
    {
      kind: 'part',
      instanceId,
      visible: false,
      view: 'front',
      partId: item.views.front.parts[0].id,
      mask,
    },
  ],
}
test('Две посадки: независимые экземпляры и строки, один персонаж, исходник не меняется', () => {
  const before = structuredClone(doc)
  const copy = asNamedCopy(doc, ' Первый ', ' Второй ')
  assert.equal(copy.formatVersion, '2.2')
  assert.notEqual(copy.projectId, doc.projectId)
  assert.deepEqual(copy.character, doc.character)
  assert.equal(copy.otherLooks[0].name, 'Первый')
  assert.equal(copy.activeLook.name, 'Второй')
  assert.equal(copy.instances[0].snapshotId, copy.snapshots[0].id)
  assert.notEqual(copy.instances[0].id, instanceId)
  assert.notEqual(copy.snapshots[0].id, snapshotId)
  const part = copy.rows[1]
  assert.equal(part.kind, 'part')
  if (part.kind === 'part') {
    assert.equal(part.instanceId, copy.instances[0].id)
    assert.equal(part.mask?.hash, mask.hash)
    delete part.mask
  }
  copy.instances[0].transforms.front!.dx = 70
  copy.instances[0].colors[item.zones[0].id] = '#ABCDEF'
  assert.deepEqual(doc, before)
  const changed = produce(copy, (d) => {
    d.character.firstName = 'Анна'
    activate(d, d.otherLooks[0].id)
  })
  assert.deepEqual(changed.rows, before.rows)
  assert.deepEqual(changed.instances, before.instances)
  assert.equal(changed.otherLooks[0].instances[0].transforms.front?.dx, 70)
  const back = produce(changed, (d) => {
    activate(d, copy.activeLook.id)
  })
  assert.equal(back.character.firstName, 'Анна')
  assert.deepEqual(back.instances, copy.instances)
  assert.equal(lookList(back).length, 2)
  assert.equal(exportName(doc), 'Проект')
  assert.match(exportName(back), /Второй$/)
})
test('Повторная копия и переключение не теряют пустой образ или скрытые детали', () => {
  const a = asNamedCopy(doc, 'Лето', 'Зима')
  const b = duplicateScene(a, 'Работа')
  const three = produce(a, (d) => {
    d.otherLooks.push(b)
    activate(d, b.id)
  })
  const cleared = produce(three, (d) => {
    d.instances = []
    d.snapshots = []
    d.rows = d.rows.filter((r) => r.kind === 'body')
    activate(d, a.activeLook.id)
  })
  assert.equal(cleared.otherLooks.find((l) => l.id === b.id)?.instances.length, 0)
  assert.equal(cleared.rows[1].visible, false)
  assert.deepEqual(cleared.instances, a.instances)
  assert.equal(normalizedName('  ЛЕТО '), normalizedName('Лето'))
  assert.equal(normalizedName('Зима/ночь'), normalizedName('Зима:ночь'))
  assert.equal(normalizedName('и\u0306'), normalizedName('Й'))
})
