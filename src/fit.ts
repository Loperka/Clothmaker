import type { BaseFile, BaseKey } from './models.ts'
import { canonical, layout } from './geometry.ts'

// The three official Forma 01 masks differ only in the two rear hands.
// Each retains its true fingerprint. An ID or version alone is not enough.
export const konturFit: BaseKey = {
  baseId: 'cd12846a-b814-44d0-81d1-000000000001',
  layoutHash: '8626fff14ca70129ac6d454e18b6c068be2dda9953acfeabaa7e75f1e5c0609b',
}
const tucked = 'e8a852087b2f3af663576796617d335fb27d3b620bfd22f8c18bdaccb909d9b8'
const rounded = '199f9c8940bb85af3af1574aa40afb69ce87c8a3b173f77ea97333555d714dcc'
const masks = new Map([
  [konturFit.layoutHash, '99e986f123badcbbbadf1522a3f938a34c65cddd11bf73d098a40c961d75604f'],
  [tucked, 'e2661a94cea1806abbbd7ad2dad71f2c7723cf721417a40ac939face68229ab9'],
  [rounded, 'b8011244534fc5607752abf567571c7c2c094001f886cfe12e8532a6216f15b7'],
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

// Geometry, not a mutable version label or the base ID alone, identifies
// this optional variant when a .CltMBase arrives via the generic importer.
export function roundedHands(base: BaseFile): boolean {
  return base.baseId === konturFit.baseId && base.layoutHash === rounded && verifiedFit(base)
}

export function compatible(a: BaseKey | BaseFile, b: BaseKey | BaseFile) {
  if (a.baseId !== b.baseId) return false
  if (a.layoutHash === b.layoutHash) return true
  return a.baseId === konturFit.baseId && verifiedFit(a) && verifiedFit(b)
}
