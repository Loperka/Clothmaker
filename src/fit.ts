import type { BaseFile, BaseKey } from './models.ts'
import { canonical, layout } from './geometry.ts'

// Kontur was fitted to the original Forma 01. The 1.0.3 revision only tucks
// the thumbs behind the hands in the rear view. Both keep their own true
// layoutHash; neither a version number nor the base ID alone grants a match.
export const konturFit: BaseKey = {
  baseId: 'cd12846a-b814-44d0-81d1-000000000001',
  layoutHash: '8626fff14ca70129ac6d454e18b6c068be2dda9953acfeabaa7e75f1e5c0609b',
}
const tucked = 'e8a852087b2f3af663576796617d335fb27d3b620bfd22f8c18bdaccb909d9b8'
const masks = new Map([
  [konturFit.layoutHash, '99e986f123badcbbbadf1522a3f938a34c65cddd11bf73d098a40c961d75604f'],
  [tucked, 'e2661a94cea1806abbbd7ad2dad71f2c7723cf721417a40ac939face68229ab9'],
])
const views = canonical(layout(1920, 1080))
function verifiedFit(key: BaseKey | BaseFile) {
  const mask = masks.get(key.layoutHash)
  if (!mask) return false
  // Packs and snapshots carry only the key. Also check the geometry of
  // actual bases, including those restored from local history.
  if (!('bodyMask' in key)) return true
  return (
    key.bodyMask.hash === mask &&
    key.handMask?.hash === '8e2c75783819d51c26830d7f69e529eb536679812c41cf867f8dad1fdee8353d' &&
    key.canvas.width === 1920 &&
    key.canvas.height === 1080 &&
    canonical(key.views) === views
  )
}

export function compatible(a: BaseKey | BaseFile, b: BaseKey | BaseFile) {
  if (a.baseId !== b.baseId) return false
  if (a.layoutHash === b.layoutHash) return true
  return a.baseId === konturFit.baseId && verifiedFit(a) && verifiedFit(b)
}
