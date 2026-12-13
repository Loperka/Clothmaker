import { useId, useLayoutEffect, useRef, useState } from 'react'
import { emotionPreview, type PortraitStyle } from './emotionSketches'
import { set, useStudio } from './store'

type Face = Required<PortraitStyle>
const classic: Face = { eyes: 'classic', freckles: false }
const shapes = { classic: 'Классические', round: 'Круглые', almond: 'Миндалевидные' }
const useFace = () => useStudio((s) => s.sketchFace ?? classic)

export function FaceCaption() {
  const face = useFace()
  return (
    <div className="row faceCaption">
      <small aria-live="polite">
        Форма 01 · {shapes[face.eyes].toLowerCase()} глаза{face.freckles ? ' · веснушки' : ''}
      </small>
      <small>Свой рисунок: PNG, JPEG или WebP до 16 МиБ</small>
    </div>
  )
}

function Example({ eyes, freckles }: Face) {
  const preview = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    preview.current?.replaceChildren(emotionPreview('neutral', 'normal', 320, { eyes, freckles }))
  }, [eyes, freckles])
  return <span ref={preview} aria-hidden="true" />
}

export function FacePicker({ close }: { close: () => void }) {
  const group = useId()
  const current = useFace()
  const spots = useRef<HTMLInputElement>(null)
  const standard = useRef<HTMLInputElement>(null)
  const confirm = useRef<HTMLButtonElement>(null)
  const [draft, choose] = useState(current)
  const plain = draft.eyes === 'classic' && !draft.freckles
  return (
    <div
      className="stack facePicker"
      onMouseDown={(e) => {
        // Keep Escape local after a click on the instructions or other non-controls.
        if (e.button === 0 && !(e.target as Element).closest('button, input, label')) e.preventDefault()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          if (e.target === (e.shiftKey ? spots : confirm).current) {
            e.preventDefault()
            ;(e.shiftKey ? confirm : spots).current?.focus()
          }
        }
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          close()
        }
      }}
    >
      <div className="row">
        <h3 id={group}>Форма глаз</h3>
        <span className="grow" />
        <label className="row">
          <input
            type="checkbox"
            ref={spots}
            checked={draft.freckles}
            onChange={(e) => choose({ ...draft, freckles: e.target.checked })}
          />
          Веснушки
        </label>
      </div>
      <div className="faceOptions" role="radiogroup" aria-labelledby={group}>
        {(Object.keys(shapes) as Face['eyes'][]).map((eyes) => (
          <label key={eyes} className="faceOption">
            <Example eyes={eyes} freckles={draft.freckles} />
            <span className="row">
              <input
                type="radio"
                ref={eyes === 'classic' ? standard : undefined}
                name={group}
                value={eyes}
                autoFocus={eyes === current.eyes}
                checked={eyes === draft.eyes}
                onChange={() => choose({ ...draft, eyes })}
              />
              {shapes[eyes]}
            </span>
          </label>
        ))}
      </div>
      <p>
        Это лицо появится на новых эскизах. Готовые портреты не изменятся.
        <br />
        При повторном открытии проекта рисунки останутся, а настройки лица сбросятся.
      </p>
      <div className="row">
        <button
          disabled={plain}
          className="border"
          onClick={() => {
            choose(classic)
            standard.current?.focus()
          }}
        >
          По умолчанию
        </button>
        <span className="grow" />
        <button className="border" onClick={close}>
          Отмена
        </button>
        <button
          className="primary"
          ref={confirm}
          onClick={() => {
            set({ sketchFace: plain ? undefined : draft })
            close()
          }}
        >
          Выбрать лицо
        </button>
      </div>
    </div>
  )
}
