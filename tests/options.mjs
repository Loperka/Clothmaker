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
  await p.close()
  console.log('PASS короткие списки: выбор, фильтры, справка с клавиатуры и сохранность своего текста')
}
