import { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDown, PersonStanding, X } from 'lucide-react'
import { names } from './geometry'
import { displayLooks } from './looks'
import type { NamedProject, View } from './models'
import { compose } from './render'
import './compare.css'

const angles = ['front', 'left', 'right', 'back', 'all'] as const
type Angle = View | 'all'
const angleName = (view: Angle) => (view === 'all' ? 'Все ракурсы' : names[view])
const sides = ['Образ слева', 'Образ справа']

function Paper({
  doc,
  id,
  label,
  view,
  silhouette,
}: {
  doc: NamedProject
  id: string
  label: string
  view: Angle
  silhouette: boolean
}) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const paper = ref.current!
    let current = true
    // Draw the selected scene directly. No activation, editable copy or new image asset.
    const frame = requestAnimationFrame(async () => {
      const scene = id === doc.activeLook.id ? doc : doc.otherLooks.find((l) => l.id === id)!
      try {
        const canvas = await compose(
          { base: doc.base, instances: scene.instances, snapshots: scene.snapshots, rows: scene.rows },
          silhouette ? 'silhouette' : 'color',
          view === 'all' ? undefined : view,
        )
        if (current) paper.replaceChildren(canvas)
      } catch {
        if (current) paper.textContent = 'Не удалось показать образ'
      }
    })
    return () => {
      current = false
      cancelAnimationFrame(frame)
      paper.replaceChildren()
    }
  }, [doc, id, view, silhouette])
  return <div ref={ref} className="comparePaper bg3" role="img" aria-label={label} />
}

export function CompareLooks({ doc, close }: { doc: NamedProject; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [pair, setPair] = useState([doc.activeLook.id, doc.otherLooks[0].id])
  const [view, setView] = useState<Angle>('front')
  const [silhouette, setSilhouette] = useState(false)
  const looks = displayLooks(doc)
  const selected = pair.map((id) => looks.find((l) => l.id === id)!)
  const choose = (side: number, id: string) => {
    // Selecting the opposite look exchanges sides, even with just two looks.
    setPair((prev) =>
      prev.map((value, index) => (index === side ? id : value === id ? prev[side] : value)),
    )
  }
  useLayoutEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.querySelector('select')?.focus()
    return () => element.close()
  }, [])
  return (
    <dialog
      className="dialog compare"
      ref={dialog}
      aria-labelledby="compareTitle"
      onCancel={close}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          // Don't let the backdrop take focus back after the dialog closes.
          e.preventDefault()
          close()
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Tab') {
          const controls = e.currentTarget.querySelectorAll<HTMLElement>('button, select')
          const first = controls[0],
            last = controls[controls.length - 1]
          if (e.target === (e.shiftKey ? first : last)) {
            e.preventDefault()
            ;(e.shiftKey ? last : first).focus()
          }
        }
        if ((e.ctrlKey || e.metaKey) && ['KeyS', 'KeyO', 'KeyN'].includes(e.code)) e.preventDefault()
      }}
    >
      <div className="row compareTools">
        <h2 id="compareTitle">Сравнить образы</h2>
        <div className="seg" role="group" aria-label="Общий ракурс">
          {angles.map((angle) => (
            <button
              key={angle}
              className={view === angle ? 'on' : ''}
              aria-pressed={view === angle}
              onClick={() => setView(angle)}
            >
              {angleName(angle)}
            </button>
          ))}
        </div>
        <button
          className={silhouette ? 'accent' : 'border'}
          aria-pressed={silhouette}
          onClick={() => setSilhouette(!silhouette)}
        >
          <PersonStanding /> Силуэт
        </button>
        <button className="icon" title="Закрыть" aria-label="Закрыть" onClick={close}>
          <X />
        </button>
      </div>
      <div className="compareGrid">
        {selected.map(({ id, name }, side) => (
          <div className="compareChoice" key={side}>
            <span aria-hidden="true">{name}</span>
            <ChevronDown aria-hidden="true" />
            <select aria-label={sides[side]} value={id} onChange={(e) => choose(side, e.target.value)}>
              {looks.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
        ))}
        {selected.map(({ id, name }, side) => (
          <Paper
            key={id}
            doc={doc}
            id={id}
            view={view}
            silhouette={silhouette}
            label={[sides[side], name, angleName(view), silhouette ? 'силуэт' : 'в цвете'].join(', ')}
          />
        ))}
      </div>
    </dialog>
  )
}
