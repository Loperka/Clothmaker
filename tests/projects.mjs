import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import JSZip from 'jszip'

const button = (page, name) => page.getByRole('button', { name, exact: true })
async function pick(page, name, file) {
  const [input] = await Promise.all([page.waitForEvent('filechooser'), button(page, name).click()])
  await input.setFiles(file)
}
async function save(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Сохранить').click(),
  ])
  const buffer = readFileSync(await download.path())
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true })
  const doc = JSON.parse(await zip.file('project.json').async('text'))
  return { file: { name: download.suggestedFilename(), buffer, mimeType: 'application/zip' }, doc, zip }
}
async function open(page, file) {
  await page.getByTitle('Меню проекта').click()
  await pick(page, /Открыть файл/, file)
}
export async function checkBase(openDemo) {
  const page = await openDemo()
  page.on('dialog', (d) => d.accept())
  await page.getByTitle('Меню проекта').click()
  await button(page.getByRole('banner'), 'Манекен').click()
  await pick(page, 'Загрузить свой рисунок', 'artist/Forma-01.png')
  const cut = page.getByLabel('Разделитель 1')
  await cut.fill('400.5')
  await cut.blur()
  await page.getByRole('alert').waitFor()
  assert.ok(await button(page, 'Применить базу').isDisabled())
  await cut.fill('401')
  await button(page, 'Применить базу').click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  const { doc, file } = await save(page)
  assert.equal(doc.base.views.left.rect.x, 401)
  assert.equal(doc.base.formatVersion, '2.0')
  const fresh = await openDemo()
  await open(fresh, file)
  await button(fresh, doc.name).waitFor()
  assert.equal((await save(fresh)).doc.base.views.right.rect.width, 401)
  await page.close()
  await fresh.close()
  console.log('PASS', '400.5 отклонено, 401 сохранено и открыто')
}
