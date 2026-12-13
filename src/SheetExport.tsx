import { useEffect, useState, useRef } from 'react'
import { Download } from 'lucide-react'
import type { ProjectFile } from './models'
import { characterSheet, sections, type SheetOptions } from './characterSheet'
import { job, set, notify } from './store'
import { png } from './export'
import { desktop } from './files'
import { exportName } from './looks'

export function SheetExport({ doc }: { doc: ProjectFile }) {
  const [options, change] = useState<SheetOptions>({
    title: true,
    portraits: true,
    notes: true,
    palette: true,
  })
  const [sheet, ready] = useState<Awaited<ReturnType<typeof characterSheet>>>()
  const [error, fail] = useState('')
  const preview = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let canceled = false
    fail('')
    ready(undefined)
    preview.current?.replaceChildren()
    void characterSheet(doc, options)
      .then((result) => {
        const { board } = result
        if (canceled) return
        board.className = 'sheetPreview'
        preview.current?.append(board)
        ready(result)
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
      {sheet && sheet.shortened.length > 0 && (
        <small role="status" title={sheet.shortened.join(', ')}>
          На листе длинные описания сокращены многоточием. В проекте текст остаётся целиком.
        </small>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row">
        <button className="border" onClick={() => set({ modal: 'character' })}>
          К персонажу
        </button>
        <span className="grow" />
        <small>
          {sheet ? sheet.board.width + ' × ' + sheet.board.height + ' px' : error ? '' : 'Готовлю лист…'}
        </small>
        <button
          className="primary"
          disabled={!sheet}
          onClick={() =>
            job('Экспорт листа', async () => {
              if (sheet && (await png(sheet.board, exportName(doc) + ' - лист персонажа'))) {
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
