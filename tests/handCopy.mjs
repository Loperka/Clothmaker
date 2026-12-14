import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'
import { button, open, save } from './projects.mjs'

const action = 'Сохранить копию с новым контуром кистей'
const confirm = 'Копия скачана · открыть'
const stay = 'Остаться в исходном'
const click = (p, name) => button(p, name).click()
const menu = async (p) => {
  await p.getByTitle('Меню проекта').click()
  await button(p.getByRole('banner'), 'Манекен').press('Space')
}

const scene = ({ savedAt, preview, base, projectId, name, ...data }) => data
const content = ({ savedAt, ...data }) => data

async function request(p) {
  await p.waitForFunction(() => document.querySelector('.handOption button')?.disabled === false)
  const [dl] = await Promise.all([p.waitForEvent('download'), button(p, action).press('Enter')])
  await button(p, stay).waitFor()
  assert.ok(await button(p, stay).evaluate((b) => b === document.activeElement))
  assert.equal(await button(p.getByRole('dialog'), 'Файл скачан').count(), 0)
  assert.ok(await p.locator('footer').evaluate((f) => f.inert))
  assert.equal(await p.getByRole('dialog').locator('bdi').innerText(), dl.suggestedFilename())
  const file = {
    name: dl.suggestedFilename(),
    buffer: readFileSync(await dl.path()),
    mimeType: 'application/zip',
  }
  const zip = await JSZip.loadAsync(file.buffer, { checkCRC32: true })
  const doc = JSON.parse(await zip.file('project.json').async('text'))
  return { file, doc }
}

export async function checkHandCopy(openDemo, single, named) {
  // The inactive look includes a local part mask and its own colour and transforms.
  assert.ok(named.doc.otherLooks[0].rows.some((r) => r.mask))
  for (const { file, doc } of [single, named]) {
    const p = await openDemo()
    await p.setViewportSize({ width: 930, height: 600 })
    await open(p, file)
    await button(p, doc.name).waitFor()
    for (const entry of [button(p.locator('.layerList'), 'Манекен'), p.getByTitle('Сменить манекен')]) {
      await entry.press('Space')
      await p
        .getByRole('dialog')
        .getByText(/Кисти со спины/)
        .click()
      await p.keyboard.press('Escape')
      assert.ok(await entry.evaluate((b) => b === document.activeElement))
    }
    await p.getByTitle('Меню проекта').click()
    await click(p, 'Переименовать')
    const name = doc.name + ' плюс'
    await p.getByRole('dialog').getByRole('textbox').fill(name)
    await click(p, 'Готово')
    const before = await save(p)
    assert.equal(before.doc.base.version, '1.0.3')
    assert.deepEqual(scene(before.doc), scene(doc))
    // Importing the optional .CltMBase cannot quietly edit the current project.
    await open(p, 'src/data/Forma-01-Rounded.CltMBase')
    await button(p, action).waitFor()
    await p.waitForFunction(() => document.querySelector('.handOption button')?.disabled === false)
    assert.ok(
      await p
        .locator('.dialog .inside')
        .evaluate((b) => b.clientWidth === b.scrollWidth && b.clientHeight === b.scrollHeight),
    )
    assert.ok(
      await p.locator('.baseOverview button').evaluateAll((buttons) =>
        buttons.every((b) => {
          const r = b.getBoundingClientRect()
          return b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        }),
      ),
    )
    const [old, next] = await p
      .locator('.handOption canvas')
      .evaluateAll((cs) => cs.map((c) => c.toDataURL()))
    assert.notEqual(old, next)
    const declined = await request(p)
    await click(p, stay)
    await button(p, name + ' *').waitFor()
    assert.ok(await p.getByTitle('Меню проекта').evaluate((b) => b === document.activeElement))
    await button(p, 'Файл скачан').waitFor()
    assert.deepEqual(content((await save(p)).doc), content(before.doc))
    await p.keyboard.press('Control+z')
    await button(p, doc.name).waitFor()
    await p.keyboard.press('Control+y')
    await button(p, name + ' *').waitFor()
    await menu(p)
    const copy = await request(p)
    assert.notEqual(copy.doc.projectId, declined.doc.projectId)
    assert.notEqual(copy.doc.projectId, doc.projectId)
    assert.notEqual(copy.file.name, before.file.name)
    assert.equal(copy.doc.name, 'Кисти · ' + name)
    assert.equal(copy.doc.base.version, '1.0.4')
    assert.deepEqual(scene(copy.doc), scene(before.doc))
    await click(p, confirm)
    await button(p, copy.doc.name).waitFor()
    assert.ok(await p.getByTitle('Отменить (Ctrl Z)').isDisabled())
    assert.deepEqual(content((await save(p)).doc), content(copy.doc))
    await p.keyboard.press('Control+n')
    await button(p, 'Новый проект').waitFor()
    assert.deepEqual((await save(p)).doc.base, doc.base)
    await open(p, copy.file)
    await button(p, copy.doc.name).waitFor()
    await menu(p)
    assert.equal(await button(p, action).count(), 0)
    await click(p, 'Вернуть встроенную базу')
    await p.getByRole('dialog').waitFor({ state: 'hidden' })
    const restored = (await save(p)).doc
    assert.deepEqual(restored.base, doc.base)
    assert.equal(restored.projectId, copy.doc.projectId)
    assert.deepEqual(scene(restored), scene(copy.doc))
    await p.keyboard.press('Control+z')
    assert.deepEqual(content((await save(p)).doc), content(copy.doc))
    await p.close()
  }
  console.log(
    'PASS контур кистей: копии 2.1 и 2.2, импорт базы, отмена, маска соседнего образа, восстановление и Ctrl+N',
  )
}
