import assert from 'node:assert/strict'
import { button, save } from './projects.mjs'

const field = (page, label) => page.getByLabel(label, { exact: true })
async function checkHelp(page, input, name, text) {
  const before = await input.inputValue()
  const toggle = button(page, 'Справка: ' + name)
  const info = page.locator('[id="' + (await toggle.getAttribute('aria-controls')) + '"]')
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  assert.ok(await info.isHidden())
  await toggle.press('Enter')
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
  assert.ok(await info.isVisible())
  assert.ok((await info.innerText()).includes(text))
  assert.equal(await input.inputValue(), before)
  await toggle.press('Space')
  assert.ok(await info.isHidden())
  assert.equal(await input.inputValue(), before)
}

export async function checkOptions(openDemo) {
  const p = await openDemo()
  await p.setViewportSize({ width: 930, height: 660 })
  await button(p, 'Персонаж').click()
  const first = field(p, 'Имя')
  const last = field(p, 'Фамилия')
  await first.fill('Свое имя')
  await last.fill('Своя фамилия')
  const compact = () =>
    p
      .locator('.optionList li:visible')
      .evaluateAll(
        (rows) =>
          rows.length > 0 && rows.every((r) => r.offsetHeight < 44 && r.scrollWidth <= r.clientWidth),
      )
  assert.ok(await compact())
  await field(p, 'Поиск в справочнике').fill('артем')
  await checkHelp(p, first, 'Артём', 'Артемиды')
  await button(p, 'Artyom').press('Enter')
  assert.equal(await first.inputValue(), 'Artyom')
  assert.equal(await last.inputValue(), 'Своя фамилия')
  await field(p, 'Поиск в справочнике').clear()
  await field(p, 'Тип имени').selectOption('familyName')
  await field(p, 'Где встречается').selectOption('Япония')
  assert.ok(await button(p, 'Artyom').isHidden())
  await checkHelp(p, last, '田中', 'рисового поля')
  await button(p, 'Танака').click()
  assert.equal(await last.inputValue(), 'Танака')
  assert.equal(await first.inputValue(), 'Artyom')

  const manual = 'Мой текст  '
  for (const [tab, label, name, hint] of [
    ['Внешность', 'Внешность', 'Веснушки', 'Мелкие точки на переносице и скулах.'],
    ['Характер', 'Черты характера', 'Осторожность', 'Перед поездкой продумывает запасной маршрут.'],
  ]) {
    await button(p, tab).click()
    if (tab === 'Характер') await p.getByText('Примеры черт и поведения').click()
    const input = p.getByRole('textbox', { name: label, exact: true })
    await input.fill(manual)
    assert.ok(await compact())
    await checkHelp(p, input, name, hint)
    await button(p, name).press('Space')
    assert.equal(await input.inputValue(), manual + '\n' + name + '. ' + hint)
    await input.fill('я'.repeat(1200))
    await button(p, name).click()
    assert.equal(await input.inputValue(), 'я'.repeat(1200))
  }
  await button(p, 'К гардеробу').click()
  const { character } = (await save(p)).doc
  assert.deepEqual([character.firstName, character.familyName], ['Artyom', 'Танака'])
  await button(p, 'Файл скачан').click()
  await button(p, 'Персонаж').click()
  const notes = 'Оставить как есть.  '
  await field(p, 'О персонаже').fill(notes)
  const kind = field(p, 'Тип имени')
  const place = field(p, 'Где встречается')
  const query = field(p, 'Поиск в справочнике')
  await kind.selectOption('firstName')
  await place.selectOption('Нидерланды')
  await query.fill(' DANIEL ')
  await checkHelp(p, first, 'Daniël', 'древнееврейского')
  await button(p, 'Daniël').press('Enter')
  assert.equal(await first.inputValue(), 'Daniël')
  assert.equal(await last.inputValue(), 'Танака')
  await kind.selectOption('familyName')
  await place.selectOption('Россия')
  await query.fill('КУЗНЕЦОВА')
  assert.equal(await p.locator('.nameList li').count(), 1)
  await button(p, 'Кузнецова').click()
  await query.fill('sato')
  await p.getByText('Совпадений нет.', { exact: false }).waitFor()
  await place.selectOption('Япония')
  await checkHelp(p, last, '佐藤', 'глициния')
  assert.equal(await last.inputValue(), 'Кузнецова')
  await button(p, 'Satō').click()
  assert.equal(await first.inputValue(), 'Daniël')
  await button(p, 'К гардеробу').click()
  assert.deepEqual((await save(p)).doc.character, {
    ...character,
    firstName: 'Daniël',
    familyName: 'Satō',
    notes,
  })
  await p.close()
  console.log(
    'PASS короткие списки: варианты имён, диакритика, фильтры, справка и сохранность своего текста',
  )
}
