import type { OutfitScene, LookInfo, NamedProject, SingleProject, ProjectFile } from './models.ts'

export const maxLooks = 6
export const lookNameLimit = 36
// Two labels must also remain distinct when exported to filenames.
export const normalizedName = (s: string) =>
  s
    .trim()
    .normalize()
    .replace(/[\\/:*?"<>|]/g, '-')
    .toLocaleLowerCase('ru')
const id = () => crypto.randomUUID() as string

// Only these three fields travel with an outfit. The fitted base, character,
// project identity and portraits stay at the root and are never forked.
const scene = ({ instances, rows, snapshots }: OutfitScene) => ({ instances, rows, snapshots })

export function duplicateScene(original: OutfitScene, name: string) {
  const copy = structuredClone(scene(original))
  const remap = new Map<string, string>()
  for (const snapshot of copy.snapshots) {
    const next = id()
    remap.set(snapshot.id, next)
    snapshot.id = next
  }
  const keys = new Map<string, string>()
  for (const i of copy.instances) {
    i.snapshotId = remap.get(i.snapshotId)!
    const next = id()
    keys.set(i.id, next)
    i.id = next
  }
  for (const r of copy.rows) if (r.kind === 'part') r.instanceId = keys.get(r.instanceId)!
  return { id: id(), name: name.trim(), ...copy }
}

export function asNamedCopy(doc: SingleProject, first: string, second: string): NamedProject {
  const copy = duplicateScene(doc, second)
  return {
    ...doc,
    formatVersion: '2.2',
    projectId: id(),
    name: doc.name.slice(0, 164).trimEnd() + ' — образы',
    activeLook: { id: copy.id, name: copy.name },
    otherLooks: [{ id: id(), name: first.trim(), ...scene(doc) }],
    ...scene(copy),
  }
}

export function lookList(doc: NamedProject): LookInfo[] {
  return [doc.activeLook, ...doc.otherLooks].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
}

// The native selector collapses whitespace. Disambiguate only conflicting
// labels in list order, reserving any real name that already looks suffixed.
// A display suffix is never written to an archive or a rename field.
export function displayLooks(doc: NamedProject) {
  const looks = lookList(doc).map(({ id, name }) => ({
    id,
    name,
    key: name.trim().replace(/\s+/gu, ' ').normalize(),
  }))
  const used = new Set(looks.map((l) => l.key))
  return looks.map(({ id, name, key }) => {
    if (!looks.some((l) => l.id !== id && l.key === key)) return { id, name, suffix: '' }
    let n = 1
    while (used.has(key + ' · ' + n)) n++
    const suffix = ' · ' + n
    used.add(key + suffix)
    return { id, name: key + suffix, suffix }
  })
}

// Single source of truth: the current scene stays on the project itself.
// Swap, never copy it into a second editable "current look" cache.
export function activate(doc: NamedProject, nameId: string) {
  const index = doc.otherLooks.findIndex((l) => l.id === nameId)
  if (index < 0) return
  const next = doc.otherLooks[index]
  doc.otherLooks[index] = { ...doc.activeLook, ...scene(doc) }
  doc.activeLook = { id: next.id, name: next.name }
  Object.assign(doc, scene(next))
}

// Use the selector's order, wrapping from the last name to the first.
// A 2.2 project is never allowed to contain just one look.
export function nextAfterRemoval(doc: NamedProject) {
  if (doc.otherLooks.length < 2) return
  const order = lookList(doc)
  const index = order.findIndex((look) => look.id === doc.activeLook.id)
  return order[(index + 1) % order.length]
}

export function removeActiveLook(doc: NamedProject, expectedId: string) {
  const next = nextAfterRemoval(doc)
  if (!next || doc.activeLook.id !== expectedId) return
  // Move the outgoing scene off the root before dropping its reference.
  // Leave all assets intact: another outfit or Undo can still need them.
  activate(doc, next.id)
  doc.otherLooks = doc.otherLooks.filter((look) => look.id !== expectedId)
}

export function exportName(doc: ProjectFile) {
  return doc.formatVersion === '2.2' ? doc.name + ' - ' + doc.activeLook.name : doc.name
}
