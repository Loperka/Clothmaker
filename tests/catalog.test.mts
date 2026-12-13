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

test('Поиск не меняет написание и различает значимые знаки других письменностей', () => {
  for (const [query, field, place, expected] of [
    [' DANIEL ', 'firstName', 'Нидерланды', 'Daniël'],
    ['DANIE\u0308L', 'firstName', 'Нидерланды', 'Daniël'],
    ['зоэ', 'firstName', 'Нидерланды', 'Zoë'],
    ['zoe', 'firstName', 'Нидерланды', 'Zoë'],
    ['наде\u0301жда', 'firstName', 'Россия', 'Надежда'],
    ['кузнецова', 'familyName', 'Россия', 'Кузнецов'],
    ['Kuznetsov', 'familyName', 'Россия', 'Кузнецов'],
    ['SATO', 'familyName', 'Япония', '佐藤'],
    ['やまた\u3099', 'familyName', 'Япония', '山田'],
  ]) {
    assert.deepEqual(
      findNames(query, field, place).map((e) => e.spellings[0]),
      [expected],
    )
  }
  assert.equal(findNames('やまた', 'familyName', 'Япония').length, 0)
  assert.equal(findNames('sato', 'familyName', 'Англия').length, 0)
  assert.equal(findNames('Zoë', 'firstName', 'Греция').length, 0)
  assert.equal(findNames('Кузнецова', 'firstName', 'Россия').length, 0)
})

test('Варианты в одной статье, в четырёх регионах можно выбрать и имя, и фамилию', () => {
  const aliases = new Set<string>()
  for (const { field, spellings } of catalog) {
    assert.ok(spellings.some((s) => /\p{Script=Cyrillic}/u.test(s)))
    for (const spelling of spellings) {
      const key = field + ':' + spelling.normalize().toLowerCase()
      assert.ok(!aliases.has(key), key)
      aliases.add(key)
    }
  }
  for (const place of ['Россия', 'Англия', 'Нидерланды', 'Япония']) {
    assert.ok(findNames('', 'firstName', place).length >= 4)
    assert.ok(findNames('', 'familyName', place).length >= 4)
  }
})
