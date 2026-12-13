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

export function exportName(doc: ProjectFile) {
  return doc.formatVersion === '2.2' ? doc.name + ' - ' + doc.activeLook.name : doc.name
}
