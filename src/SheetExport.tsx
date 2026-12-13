import { useEffect, useState, useRef } from 'react'
import { Download } from 'lucide-react'
import type { ProjectFile } from './models'
import { characterSheet, sections, type SheetOptions } from './characterSheet'
import { job, set, notify } from './store'
import { png } from './export'
import { desktop } from './files'

export function SheetExport({ doc }: { doc: ProjectFile }) {
  const [options, change] = useState<SheetOptions>({
    title: true,
    portraits: true,
    notes: true,
    palette: true,
  })
  const [sheet, ready] = useState<HTMLCanvasElement>()
  const [error, fail] = useState('')
  const preview = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let canceled = false
    fail('')
    ready(undefined)
    preview.current?.replaceChildren()
    void characterSheet(doc, options)
      .then((board) => {
        if (canceled) return
        board.className = 'sheetPreview'
        preview.current?.append(board)
        ready(board)
      })
      .catch((e) => {
        if (!canceled) fail(e.message)
      })
    return () => {
      canceled = true
    }
  }, [doc, options])
  return (
    <>
      <div className="sheetOptions">
        {(Object.keys(sections) as (keyof SheetOptions)[]).map((key) => (
          <label key={key}>
            <input
              type="checkbox"
              checked={options[key]}
              onChange={(e) => change({ ...options, [key]: e.target.checked })}
            />
            {sections[key]}
          </label>
        ))}
      </div>
      <div ref={preview} className="preview" />
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="border" onClick={() => set({ modal: 'character' })}>
          К персонажу
        </button>
        <span className="grow" />
        <small>
          {sheet ? sheet.width + ' × ' + sheet.height + ' px' : error ? '' : 'Готовлю лист…'}
        </small>
        <button
          className="primary"
          disabled={!sheet}
          onClick={() =>
            job('Экспорт листа', async () => {
              if (sheet && (await png(sheet, doc.name + ' - лист персонажа'))) {
                set({ modal: '' })
                notify(desktop ? 'Лист сохранён' : 'Лист передан браузеру для скачивания')
              }
            })
          }
        >
          <Download />
          Сохранить PNG
        </button>
      </div>
    </>
  )
}
