import assert from 'node:assert/strict'

// The layer list reuses its image nodes as a row changes from one garment
// to the next. A revoked URL must never still be assigned to a live node,
// even when its pending request has not reached the browser yet.
export async function checkAssetLifecycle(openDemo) {
  const page = await openDemo()
  const ready = () =>
    page.waitForFunction(() => {
      const images = [...document.querySelectorAll('.layerName img')]
      return images.length === 4 && images.every((el) => el.complete && el.naturalWidth)
    })
  await ready()
  await page.evaluate(async () => {
    const images = () => [...document.querySelectorAll('.layerName img')]
    const revoked = new Set()
    const revoke = URL.revokeObjectURL
    const problems = []
    URL.revokeObjectURL = (url) => {
      if (images().some((el) => el.src === url)) problems.push('revoked while assigned')
      revoked.add(url)
      revoke.call(URL, url)
    }
    document.addEventListener(
      'error',
      (e) => {
        if (e.target instanceof HTMLImageElement) problems.push('image load failed')
      },
      true,
    )
    const snapshot = () =>
      images().map((img) => {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth
        canvas.height = img.naturalHeight
        canvas.getContext('2d').drawImage(img, 0, 0)
        return [img.parentElement.title, canvas.toDataURL()]
      })
    const start = images().map((el) => el.src)
    const original = JSON.stringify(snapshot())
    window.checkThumbnails = () => {
      const live = images().map((el) => el.src)
      const removed = start.filter((url) => !live.includes(url))
      return {
        problems,
        released: removed.length > 0 && removed.every((url) => revoked.has(url)),
        restored: original === JSON.stringify(snapshot()),
      }
    }
    const frame = () => new Promise(requestAnimationFrame)
    for (const name of ['Случайный комплект', 'Отменить (Ctrl Z)']) {
      const button = document.querySelector('[title="' + name + '"]')
      for (let i = 0; i < 16; i++) {
        if (button.disabled) throw Error(name)
        button.click()
        await frame()
      }
    }
  })
  await ready()
  const result = await page.evaluate(() => window.checkThumbnails())
  await page.close()
  assert.deepEqual(result, { problems: [], released: true, restored: true })
  console.log(
    'PASS',
    'Быстрая смена комплектов и отмена: миниатюры восстановлены, старые ссылки освобождены',
  )
}
