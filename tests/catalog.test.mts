import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog, findNames } from '../src/nameCatalog.ts'

test('Фильтры сохраняют написание, тип и область употребления', () => {
  assert.equal(findNames(' артем ', 'firstName', 'Россия')[0].spellings[0], 'Артём')
  assert.equal(findNames('Артём', 'familyName').length, 0)
  assert.equal(findNames('はな', 'firstName', 'Япония')[0].spellings[0], '花')
  assert.equal(findNames('танак', 'familyName', 'Япония')[0].spellings[0], '田中')
  for (const entry of catalog) {
    assert.ok(entry.meaning && entry.origin && entry.sources.length)
    assert.ok(entry.sources.every((source) => new URL(source).protocol === 'https:'))
  }
})
