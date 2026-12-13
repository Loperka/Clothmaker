const { _electron } = require('playwright-core')
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict')
const destination = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'clothmaker-qa-'))

const src = process.cwd()
;(async () => {
  let app = await _electron.launch({
    executablePath: require('electron'),
    args: [
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--user-data-dir=' + destination + '/profile',
      src,
    ],
    timeout: 30000,
  })
  try {
    const p = await app.firstWindow()
    p.setDefaultTimeout(30000)
    const errors = []
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.error('ERR', e.message)
    })
    p.on('console', (e) => {
      if (e.type() === 'error') {
        errors.push(e.text())
        console.log(e.text().slice(0, 250))
      }
    })
    p.on('dialog', (d) => d.accept())
    const wait = async () => {
      await p.waitForTimeout(120)
      await p.locator('.busy').waitFor({ state: 'hidden', timeout: 30000 })
    }
    const click = async (text) => {
      await p.getByRole('button', { name: text, exact: true }).first().click()
      await wait()
    }
    const title = async (t) =>
      p
        .locator('[title="' + t + '"]')
        .first()
        .click()
    const inspect = async (name) => {
      await p.screenshot({ path: destination + '/' + name + '.png' })
    }
    const output = async (file) =>
      app.evaluate(
        ({ dialog }, file) => {
          dialog.showSaveDialog = async () => ({ canceled: false, filePath: file })
        },
        destination + '/' + file,
      )
    await p.locator('.card').first().waitFor({ timeout: 20000 })
    await p.waitForTimeout(500)
    console.log('OPEN', await p.title(), await p.locator('.card').count(), destination)
    await p.waitForFunction(() => document.querySelector('.paper canvas').width === 1920)
    await p.waitForTimeout(500)
    await inspect('Studio')
    await output('Городской ритм.CltMProj')
    await click('Сохранить')
    await output('Городской ритм.png')
    await click('Экспорт')
    await click('Сохранить PNG')

    let card = p.locator('.card').first()
    await card.locator('.cardBody').click()
    assert.equal(await card.locator('em').innerText(), '×2')
    await card.click({ button: 'right' })
    assert.equal(await p.locator('.layer').count(), 5)
    await p.keyboard.press('Control+z')
    assert.equal(await p.locator('.layer').count(), 6)
    await p.keyboard.press('Control+y')
    assert.equal(await p.locator('.layer').count(), 5)
    await p.keyboard.press('s')
    await p.waitForTimeout(360)
    await inspect('Silhouette')
    await p.keyboard.press('v')
    await p.waitForTimeout(300)
    await p.keyboard.press('v')
    await click('Анфас')
    await p.waitForTimeout(250)
    const paper = await p.locator('.paper').boundingBox()
    const x = paper.x + paper.width * 0.52,
      y = paper.y + paper.height * 0.302
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x + 18, y + 12, { steps: 5 })
    await p.mouse.up()
    await p.waitForTimeout(300)
    await inspect('Moved')
    console.log('DRAG', await p.locator('.field input').first().inputValue())
    assert.notEqual(await p.locator('.field input').first().inputValue(), '0')
    await title('Сбросить посадку')
    await p.getByLabel('HEX').fill('#28BCC5')
    await p.getByLabel('HEX').press('Enter')
    await p.getByText('Маска перекрытия', { exact: true }).click()
    await p.locator('.props details').nth(1).getByRole('button', { name: 'Скрыть', exact: true }).click()
    await p.mouse.move(x, y)
    await p.mouse.down()
    await p.mouse.move(x + 20, y + 20, { steps: 10 })
    await p.mouse.up()
    await p.waitForTimeout(500)
    await p.keyboard.press('Escape')
    await inspect('Mask')
    await output('Костюм.CltMProj')
    await p.locator('.file>button').click()
    await click('Сохранить как…')
    assert.ok(fs.statSync(destination + '/Костюм.CltMProj').size > 100000)
    await click('Все виды')
    for (const [v, file] of [
      ['look', 'Образ.png'],
      ['template', 'База.png'],
      ['clothes', 'Одежда.png'],
      ['mood', 'Лист.png'],
    ]) {
      await click('Экспорт')
      await p.locator('.dialog select').first().selectOption(v)
      await output(file)
      await click('Сохранить PNG')
      assert.ok(fs.existsSync(destination + '/' + file))
      console.log('EXPORT', file)
    }
    await click('Создать пак')
    await inspect('Creator')
    const filepick = async (button, file) => {
      const [f] = await Promise.all([
        p.waitForEvent('filechooser'),
        p.getByRole('button', { name: button }).first().click(),
      ])
      await f.setFiles(destination + '/' + file)
      await wait()
    }
    await filepick('Контур или плоский рисунок', 'Одежда.png')
    await filepick('Добавить фото', 'Образ.png')
    await p.getByPlaceholder('Материал').fill('Лён')
    await click('Проверить посадку')
    await click('Сохранить в черновики')
    await p.getByPlaceholder('Название библиотеки').fill('Тестовая')
    await p.locator('label').filter({ hasText: 'Установить после сборки' }).click()
    await output('Пак.CltMLib')
    await click('Сохранить библиотеку')
    assert.ok(fs.statSync(destination + '/Пак.CltMLib').size > 3000)
    console.log('CREATOR OK')
    const open = async (file) => {
      await p.locator('.file>button').click()
      const [f] = await Promise.all([
        p.waitForEvent('filechooser'),
        p.locator('.popup button').nth(1).click(),
      ])
      await f.setFiles(destination + '/' + file)
      await wait()
    }
    await open('Пак.CltMLib')
    assert.equal(await p.locator('.card').count(), 16)
    await p.locator('.cardBody').last().click()
    await p.locator('.tabs button').last().click()
    await click('Копировать')
    console.log('PHOTO', await app.evaluate(({ clipboard }) => clipboard.readImage().getSize()))
    await p.waitForTimeout(2700)
    await p.locator('.tabs button').first().click()
    await open('Костюм.CltMProj')
    assert.equal(await p.locator('.layer').count(), 5)
    await output('Снова.png')
    await click('Экспорт')
    await click('Сохранить PNG')
    assert.ok(
      fs.readFileSync(destination + '/Образ.png').equals(fs.readFileSync(destination + '/Снова.png')),
    )
    console.log('ROUNDTRIP OK, SAME PNG')
    await p.reload()
    await p.locator('.card').first().waitFor({ timeout: 30000 })
    if (!(await p.getByText('Продолжить без восстановления').count())) {
      await p.locator('.file>button').click()
      await click('Резервные копии')
    }
    await p.getByRole('button', { name: 'Восстановить' }).first().click()
    await p.waitForTimeout(700)
    console.log('RESTORE', await p.locator('.card').count(), await p.locator('.layer').count())
    assert.equal(await p.locator('.card').count(), 16)
    assert.equal(await p.locator('.layer').count(), 6)
    await inspect('Restore')
    assert.deepEqual(errors, [])
    console.log('PASS')
  } catch (e) {
    const p = await app.firstWindow()
    console.log((await p.locator('body').innerText()).slice(-800))
    await p.screenshot({ path: destination + '/Failure.png' })
    throw e
  } finally {
    await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  }
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
