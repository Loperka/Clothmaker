import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { button, isolated, open, save } from './projects.mjs'

const views = ['right', 'left', 'front', 'back']
const layer = (page, name) => page.locator('.layer').filter({ hasText: name })
const drag = (page, to = 'Бомбер') => layer(page, 'Брюки карго').dragTo(layer(page, to))
const inView = (doc, view) => doc.rows.filter((r) => r.kind === 'body' || r.view === view)

// Реальные ресурсы демо, по две передних детали и одной задней у каждой вещи.
// У бомбера нет спины, а в левом профиле его вручную перенесли за манекен.
async function splitOutfit({ doc, zip, file }) {
  doc.name = 'Составные слои'
  const [jacket, pants] = doc.instances
  const art = (item) => doc.snapshots.find((s) => s.id === item.snapshotId).item.views
  const row = (item, view) => doc.rows.find((r) => r.instanceId === item.id && r.view === view)
  const extra = (item, plane) => {
    const parts = art(item).front.parts
    const id = randomUUID()
    parts.push({ ...parts[0], id, plane })
    return { ...row(item, 'front'), partId: id }
  }
  pants.transforms.left.dx = 7
  delete art(jacket).back
  delete jacket.transforms.back
  const left = row(jacket, 'left')
  const back = row(jacket, 'back')
  const p = row(pants, 'front')
  const j = row(jacket, 'front')
  const p1 = extra(pants, 'behind')
  const j1 = extra(jacket, 'behind')
  const p2 = extra(pants, 'ahead')
  const j2 = extra(jacket, 'ahead')
  doc.rows = [p1, j1, left, ...doc.rows.filter((r) => r !== left && r !== back), p2, j2]
  zip.file('project.json', JSON.stringify(doc))
  return {
    file: { ...file, buffer: await zip.generateAsync({ type: 'nodebuffer' }) },
    above: [j1, p1, j, j2, p, p2],
    below: [p1, j1, p, p2, j, j2],
  }
}

export async function checkLayerOrder(openDemo) {
  const page = await openDemo()
  const original = await save(page)
  const [jacket, pants, shoes, cap] = original.doc.instances.map((i) => i.id)
  const order = (doc, view) => inView(doc, view).map((r) => r.instanceId ?? 'body')
  await drag(page)
  const raised = (await save(page)).doc
  for (const v of views) assert.deepEqual(order(raised, v), ['body', shoes, jacket, pants, cap], v)
  assert.deepEqual(raised.instances, original.doc.instances)
  await button(page, 'Анфас').click()
  await drag(page)
  const single = (await save(page)).doc
  assert.deepEqual(order(single, 'front'), ['body', shoes, pants, jacket, cap])
  for (const v of ['left', 'right', 'back']) assert.deepEqual(inView(single, v), inView(raised, v))
  await drag(page, 'Манекен')
  assert.deepEqual((await save(page)).doc.rows, single.rows)
  await page.getByTitle('Показать детали и порядок').click()
  await drag(page, 'Манекен')
  const detail = (await save(page)).doc
  assert.deepEqual(order(detail, 'front'), [pants, 'body', shoes, jacket, cap])
  for (const v of ['left', 'right', 'back']) assert.deepEqual(inView(detail, v), inView(single, v))
  await page.close()

  const fixture = await splitOutfit(original)
  const mixed = await openDemo()
  await open(mixed, fixture.file)
  await button(mixed, original.doc.name).waitFor()
  const unaffected = (d) => d.rows.filter((r) => r.instanceId !== pants)
  for (const expected of [fixture.above, fixture.below]) {
    await drag(mixed)
    const { doc } = await save(mixed)
    const parts = inView(doc, 'front').filter((r) => [pants, jacket].includes(r.instanceId))
    assert.deepEqual(parts, expected)
    assert.equal(inView(doc, 'front')[2].kind, 'body')
    assert.deepEqual(unaffected(doc), unaffected(original.doc))
    for (const v of ['left', 'back']) assert.deepEqual(inView(doc, v), inView(original.doc, v))
    assert.deepEqual(doc.instances, original.doc.instances)
  }
  await mixed.keyboard.press('Control+z')
  const { doc, file } = await save(mixed)
  assert.deepEqual(
    inView(doc, 'front').filter((r) => [pants, jacket].includes(r.instanceId)),
    fixture.above,
  )
  await mixed.close()
  const fresh = await openDemo()
  await open(fresh, file)
  await button(fresh, doc.name).waitFor()
  const reopened = (await save(fresh)).doc
  assert.deepEqual(reopened.rows, doc.rows)
  assert.deepEqual(reopened.instances, doc.instances)
  await fresh.close()
  console.log('PASS', 'Порядок слоёв: четыре вида, один вид, части за манекеном, отмена и перенос')
}

if (import.meta.main) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  try {
    await checkLayerOrder(() => isolated(browser, pathToFileURL('offline/index.html').href))
  } finally {
    await browser.close()
  }
}
