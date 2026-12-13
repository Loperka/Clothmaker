import { test } from 'node:test'
import assert from 'node:assert/strict'
import { layout, local, neutral, delta, union, bounds, canonical } from '../src/geometry.ts'
test('Разделители базы принимают только целые пиксели внутри листа', () => {
  for (const x of [0, 400.5, NaN, 800, 1920])
    assert.throws(() => layout(1920, 1080, [x, 800, 1360]), /Разделители/)
  const views = layout(1920, 1080, [401, 800, 1360])
  assert.equal(views.right.rect.width, 401)
  assert.equal(views.left.rect.x, 401)
  assert.equal(views.left.rect.width, 399)
})
test('Все области листа сходятся без перекрытий', () => {
  for (const size of [1920, 3840, 1755, 1031]) {
    const vs = Object.values(layout(size, 1080))
    let x = 0
    for (const { rect } of vs) {
      assert.equal(rect.x, x)
      x += rect.width
    }
    assert.equal(x, size)
  }
})
test('Пример из §12. Увеличение по опоре сохраняет центр', () => {
  const p = { x: 240, y: 218 },
    t = { ...neutral(), scaleX: 1.1, scaleY: 1.1 }
  assert.equal(850 + local({ x: 120, y: 208 }, p, t).x, 958)
  assert.deepEqual(local(p, p, t), p)
})
test('Обратная матрица учитывает оба отражения и вращение', () => {
  for (const rotation of [-168, -90, -30, 0, 45, 103, 179])
    for (const flipX of [true, false])
      for (const flipY of [true, false]) {
        const t = { rotation, flipX, flipY, scaleX: 0.85, scaleY: 1.5, dx: -39, dy: 65 },
          q = { x: 90, y: 100 },
          p = { x: 182, y: 51 }
        const r = local(local(q, p, t), p, t, true)
        assert.ok(Math.hypot(r.x - q.x, r.y - q.y) < 1e-8)
      }
})
test('После связывания сохраняется местная поправка', () => {
  assert.equal(delta({ ...neutral(), dx: 7 }, neutral(), { ...neutral(), dx: 3 }).dx, 10)
})
test('Обрезка слоёв по объединённым непустым границам', () => {
  const a = new Uint8ClampedArray(5 * 4 * 4)
  assert.equal(bounds(a, 5, 4), undefined)
  a[4 * 7 + 3] = 1
  a[4 * 18 + 3] = 255
  assert.deepEqual(bounds(a, 5, 4), { x: 2, y: 1, width: 2, height: 3 })
  assert.deepEqual(
    union([
      { x: 122, y: 208, width: 234, height: 296 },
      { x: 120, y: 210, width: 234, height: 300 },
    ]),
    { x: 120, y: 208, width: 236, height: 302 },
  )
})
test('Порядок полей не меняет контрольный отпечаток базы', () => {
  assert.equal(
    canonical({ z: { y: 2, x: 3 }, k: [3, 2, 1] }),
    canonical({ k: [3, 2, 1], z: { x: 3, y: 2 } }),
  )
})
test('В неравномерном листе границы проходят через три внутренних просвета', async () => {
  const { inferViews } = await import('../src/geometry.ts')
  const data = new Uint8ClampedArray(200 * 10 * 4)
  for (const [x, w] of [
    [17, 15],
    [61, 18],
    [90, 37],
    [131, 36],
  ])
    for (let y = 0; y < 10; y++) for (let a = x; a < x + w; a++) data[(y * 200 + a) * 4 + 3] = 255
  const views = inferViews(data, 200, 10)
  assert.deepEqual(
    Object.values(views).map((v) => v.rect.x),
    [0, 46, 84, 129],
  )
  assert.equal(views.front.anchors.waist.x + views.front.rect.x, 109)
})
