// Standalone: CHROMIUM_PATH=/path/to/chrome node tests/portrait-render.mjs
// Bundle the production renderer, not a second copy of its drawing code.
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { build } from 'vite'

const built = await build({
  configFile: false,
  publicDir: false,
  logLevel: 'error',
  build: {
    lib: { entry: 'src/emotionSketches.ts', name: 'Portraits', formats: ['iife'] },
    write: false,
  },
})
const code = [built].flat()[0].output.find((o) => o.type === 'chunk' && o.isEntry).code
const dir = mkdtempSync(join(tmpdir(), 'Clothmaker Раскладка '))
const errors = []
let browser
try {
  const local = join(dir, 'preview.html')
  writeFileSync(local, '<!doctype html><meta charset="utf-8">')
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH })
  const page = await browser.newPage({ offline: true, serviceWorkers: 'block' })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(pathToFileURL(local).href)
  await page.addScriptTag({ content: code })
  const counts = await page.evaluate(async () => {
    const { emotionPreview: preview, emotionSketch, intensities, sketchWidth } = Portraits
    const shapes = ['classic', 'round', 'almond']
    const slots = ['joy', 'anger', 'sadness', 'fear', 'surprise']
    const presets = [['neutral', 'normal'], ...slots.flatMap((s) => intensities.map((l) => [s, l]))]
    const pixels = (c) =>
      new Uint32Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer)
    const check = (ok, message) => {
      if (!ok) throw Error(message)
    }
    const digest = async (c) => {
      const png = await new Promise((ok) => c.toBlob(ok, 'image/png', 0.91))
      const bytes = await crypto.subtle.digest('SHA-256', await png.arrayBuffer())
      return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
    }
    // A signature includes every changed pixel AND its colors before and after the edit.
    // Moving a brow into the lid or a smile onto a freckle changes that signature.
    const delta = (a, b, w, kind) => {
      const k = w / 160,
        changed = []
      for (let i = 0; i < a.length; i++) {
        if (a[i] === b[i]) continue
        const x = Math.abs(((i % w) + 0.5) / k - 80),
          y = (Math.floor(i / w) + 0.5) / k + 34
        const inside =
          kind === 'eyes'
            ? x >= 4 && x <= 46 && y >= 92 && y <= 132
            : x >= 5 && x <= 41 && y >= 124 && y <= 137
        check(inside && a[i] >>> 24 === b[i] >>> 24, kind + ' escaped region: ' + x + ',' + y)
        changed.push(i, a[i], b[i])
      }
      check(changed.length > 0, kind + ' had no effect')
      return changed.join(',')
    }
    const marks = new Map(),
      lids = new Map(),
      saved = new Set()
    const aperture = new Map()
    for (const w of [160, sketchWidth])
      for (const [slot, level] of presets) {
        const original = preview(slot, level, w)
        const base = pixels(original)
        let round
        for (const eyes of shapes) {
          const clear = preview(slot, level, w, { eyes, freckles: false })
          const dotted = preview(slot, level, w, { eyes, freckles: true })
          const a = pixels(clear),
            b = pixels(dotted)
          const key = [slot, level, eyes].join(':')
          if (eyes === 'classic')
            check(
              base.every((v, i) => v === a[i]),
              key + ' changed default',
            )
          else {
            const sig = delta(base, a, w, 'eyes')
            if (w === sketchWidth) lids.set(key, sig)
            if (eyes === 'round') round = a
            else delta(round, a, w, 'eyes')
          }
          const dots = delta(a, b, w, 'dots')
          if (!marks.has(w)) marks.set(w, dots)
          check(marks.get(w) === dots, key + ' moved freckles ' + w)
          if (w === 160) {
            // White sclera or highlight in the eye band, excluding teeth.
            let white = 0
            for (let i = 58 * w; i < 98 * w; i++) if (a[i] === 0xffffffff) white++
            const closed =
              (slot === 'joy' && level !== 'low') || (slot === 'sadness' && level === 'high')
            check((white === 0) === closed, key + ' unexpected open/closed state')
            aperture.set(key, white)
          } else
            for (const [freckles, c] of [
              [false, clear],
              [true, dotted],
            ]) {
              const ref = await emotionSketch(slot, level, { eyes, freckles })
              check(
                ref.mime === 'image/png' && ref.hash === (await digest(c)),
                key + ' saved pixels drifted',
              )
              saved.add(ref.hash)
            }
        }
      }
    for (const eyes of shapes)
      for (const slot of ['fear', 'surprise']) {
        const [a, b, c] = intensities.map((level) => aperture.get([slot, level, eyes].join(':')))
        check(a < b && b < c, slot + ' ' + eyes + ' changed intensity order')
      }
    // Compare each mix at its actual preview/export size. In the 160 px picker
    // antialiasing of the shared furrow/crease path can vary with the brow.
    let mixes = 0
    for (const slot of slots)
      for (const eyes of intensities)
        for (const brows of intensities)
          for (const mouth of intensities) {
            const mix = { eyes, brows, mouth }
            const original = pixels(preview(slot, mix, sketchWidth))
            for (const shape of shapes) {
              const a = pixels(preview(slot, mix, sketchWidth, { eyes: shape }))
              const b = pixels(preview(slot, mix, sketchWidth, { eyes: shape, freckles: true }))
              const key = [slot, eyes, shape].join(':')
              if (shape !== 'classic')
                check(delta(original, a, sketchWidth, 'eyes') === lids.get(key), key + ' collision')
              check(
                delta(a, b, sketchWidth, 'dots') === marks.get(sketchWidth),
                key + ' freckle collision',
              )
              if (eyes === 'high' && brows === 'low' && mouth === 'normal') {
                const style = { eyes: shape, freckles: true }
                const ref = await emotionSketch(slot, mix, style)
                check(
                  ref.hash === (await digest(preview(slot, mix, sketchWidth, style))),
                  key + ' saved mix drifted',
                )
              }
            }
            mixes++
          }
    return { presets: presets.length, unique: saved.size, mixes }
  })
  assert.deepEqual(counts, { presets: 16, unique: 96, mixes: 135 })
  assert.deepEqual(errors, [])
  console.log(
    'PASS 16 expressions × 3 eye shapes × 2 freckle states, 96 matching PNGs and 135 independent mixes',
  )
} finally {
  await browser?.close()
  rmSync(dir, { recursive: true, force: true })
}
