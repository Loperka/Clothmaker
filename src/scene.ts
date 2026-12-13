import type { Instance, ProjectFile, PackInfo, Item, BaseFile, LegacyProject, Row, View } from './models'
import { blankCharacter } from './character'
import { neutral, directions } from './geometry'
import { id } from './images'
import { info } from './render'
export function fresh(base: BaseFile, name = 'Новый образ'): ProjectFile {
  return {
    kind: 'project',
    formatVersion: '2.1',
    character: blankCharacter(),
    name,
    projectId: id(),
    base,
    instances: [],
    snapshots: [],
    savedAt: new Date().toISOString(),
    rows: [{ kind: 'body', visible: true, locked: true }],
    preview: base.line,
  }
}
export function asCopy(project: LegacyProject): ProjectFile {
  return {
    ...project,
    formatVersion: '2.1',
    projectId: id(),
    character: blankCharacter(),
    name: project.name.slice(0, 165).trimEnd() + ' — копия',
  }
}
export const compatible = (from: PackInfo, b: BaseFile) =>
  from.baseId === b.baseId && from.layoutHash === b.layoutHash
export function add(d: ProjectFile, pack: PackInfo, item: Item, original?: Instance) {
  if (!compatible(pack, d.base)) throw Error('Для этой одежды нужна другая база')
  const { name, version, baseId, layoutHash, packId, author, license } = pack
  let sid = d.snapshots.find(
    (s) => s.from.packId === packId && s.from.version === version && s.item.id === item.id,
  )?.id
  if (!sid) {
    sid = id()
    d.snapshots.push({
      id: sid,
      from: { name, version, baseId, layoutHash, packId, author, license },
      item,
    })
  }
  const inst: Instance = {
    id: id(),
    snapshotId: sid,
    visible: true,
    locked: false,
    opacity: 1,
    linked: true,
    lockAspect: true,
    hsl: { hue: 0, saturation: 100, lightness: 100 },
    colors: Object.fromEntries(item.zones.map((z) => [z.id, z.defaultColor])),
    transforms: {},
  }
  if (original)
    Object.assign(inst, JSON.parse(JSON.stringify(original)), { id: id(), visible: true, locked: false })
  d.instances.push(inst)
  if (original) {
    d.rows = d.rows.flatMap((r) =>
      r.kind === 'part' && r.instanceId === original.id ? [r, { ...r, instanceId: inst.id }] : [r],
    )
  } else
    for (const v of directions) {
      const iv = item.views[v]
      if (!iv) continue
      inst.transforms[v] = neutral()
      for (const p of iv.parts) {
        const b = d.rows.findIndex((r) => r.kind === 'body'),
          ahead = p.plane === 'ahead',
          end = ahead ? d.rows.length : b
        let at = ahead ? b + 1 : 0
        while (at < end) {
          const r = d.rows[at]
          if (r.kind === 'part' && r.view === v && info(d, r).p.order > p.order) break
          at++
        }
        d.rows.splice(at, 0, { kind: 'part', instanceId: inst.id, partId: p.id, view: v, visible: true })
      }
    }
  return inst.id
}
export function remove(d: ProjectFile, key: string) {
  d.instances = d.instances.filter((i) => i.id !== key)
  d.rows = d.rows.filter((r) => r.kind === 'body' || r.instanceId !== key)
  d.snapshots = d.snapshots.filter((s) => d.instances.some((i) => i.snapshotId === s.id))
}
// Строки хранятся снизу вверх. В свёрнутом списке жест задаёт направление,
// но у каждого ракурса по обе стороны манекена свои границы группы.
export function moveGroup(d: ProjectFile, from: number, to: number, view: View | 'all') {
  const source = d.rows[from]
  const target = d.rows[to]
  if (source?.kind !== 'part' || target?.kind !== 'part' || source.instanceId === target.instanceId)
    return
  const above = from < to
  const scope = view === 'all' ? directions : [view]
  const order = (plane: Row[]) => {
    for (const v of scope) {
      const match = (id: string) => (r: Row) => r.kind === 'part' && r.view === v && r.instanceId === id
      const dest = match(target.instanceId)
      const edge = above ? plane.findLast(dest) : plane.find(dest)
      if (!edge) continue
      const moving = match(source.instanceId)
      const group = plane.filter(moving)
      if (!group.length) continue
      plane = plane.filter((r) => !moving(r))
      plane.splice(plane.indexOf(edge) + (above ? 1 : 0), 0, ...group)
    }
    return plane
  }
  const b = d.rows.findIndex((r) => r.kind === 'body')
  const rows = [...order(d.rows.slice(0, b)), d.rows[b], ...order(d.rows.slice(b + 1))]
  if (rows.some((r, i) => r !== d.rows[i])) d.rows = rows
}
export function reorder(d: ProjectFile, key: string, dir: 1 | -1) {
  for (const v of directions) {
    const rows = d.rows.filter((r) => r.kind === 'body' || r.view === v)
    const indexes = rows.flatMap((r, i) => (r.kind === 'part' && r.instanceId === key ? [i] : []))
    if (!indexes.length) continue
    const edge = dir > 0 ? indexes.at(-1)! : indexes[0],
      target = rows[edge + dir]
    if (!target || target.kind === 'body') continue
    const positions = indexes.filter(
      (j) => !rows.slice(Math.min(j, edge), Math.max(j, edge) + 1).some((r) => r.kind === 'body'),
    )
    d.rows.splice(d.rows.indexOf(target), 1)
    d.rows.splice(
      d.rows.indexOf(rows[dir > 0 ? positions[0] : positions.at(-1)!]) + (dir > 0 ? 0 : 1),
      0,
      target,
    )
  }
}
