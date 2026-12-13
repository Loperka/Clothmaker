import { useLayoutEffect, useRef, useState } from 'react'
import { CopyPlus, Check, PencilLine, Trash2 } from 'lucide-react'
import type { LookInfo, NamedProject } from './models'
import { desktop } from './files'
import {
  displayLooks,
  lookList,
  lookNameLimit,
  maxLooks,
  nextAfterRemoval,
  normalizedName,
  removeActiveLook,
} from './looks'
import {
  edit,
  get,
  job,
  set,
  switchLook,
  useStudio,
  duplicateLook,
  saveNamedCopy,
  openNamedCopy,
  type NamedCopy,
} from './store'

const close = () => set({ modal: '' })
const manage = () => set({ modal: 'looks' })

// The outer dialog (including its close button) is shared with the rest of the studio.
// Keep this modal's keyboard cycle local and skip controls disabled by the 2–6 limits.
function useLookFocus(phase: 'edit' | 'copy' | 'remove') {
  const cancel = useRef<HTMLButtonElement>(null)
  const ask = useRef<HTMLButtonElement>(null)
  const previous = useRef(phase)
  const busy = useStudio((s) => !!s.busy)
  useLayoutEffect(() => {
    const dialog = cancel.current?.closest('[role="dialog"]')
    if (!dialog || busy) return
    if (previous.current === 'remove' && phase === 'edit') ask.current?.focus()
    previous.current = phase
    if (!dialog.contains(document.activeElement)) {
      const initial = dialog.querySelector<HTMLInputElement>('input:enabled') ?? cancel.current
      initial?.focus()
    }
    const cycle = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      const controls = dialog.querySelectorAll<HTMLElement>('button:enabled, input:enabled')
      const first = controls[0],
        last = controls[controls.length - 1]
      const focused = document.activeElement
      if (dialog.contains(focused) && focused !== (e.shiftKey ? first : last)) return
      e.preventDefault()
      const target = e.shiftKey ? last : first
      target?.focus()
    }
    document.addEventListener('keydown', cycle)
    return () => document.removeEventListener('keydown', cycle)
  }, [busy, phase])
  return { cancel, ask }
}

export function LookSwitcher() {
  const d = useStudio((s) => s.doc)
  const opener = useRef<HTMLButtonElement>(null)
  const restore = useRef(false)
  const modal = useStudio((s) => s.modal)
  const busy = useStudio((s) => !!s.busy)
  useLayoutEffect(() => {
    if (modal === 'looks') restore.current = true
    else if (restore.current && !busy) {
      restore.current = false
      if (!modal) opener.current?.focus({ preventScroll: true })
    }
  }, [modal, busy])
  if (d.formatVersion === '2.1')
    return (
      <div className="row outfitBar">
        <button ref={opener} className="wide accent" aria-haspopup="dialog" onClick={manage}>
          <CopyPlus />
          Второй образ
        </button>
      </div>
    )
  const labels = displayLooks(d)
  return (
    <div className="row outfitBar">
      <select
        data-outfit=""
        aria-label="Текущий образ"
        title={labels.find((l) => l.id === d.activeLook.id)?.name}
        value={d.activeLook.id}
        onChange={(e) => switchLook(e.target.value)}
      >
        {labels.map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <button
        ref={opener}
        title="Настроить образы"
        aria-label="Настроить образы"
        aria-haspopup="dialog"
        className="icon accent"
        onClick={manage}
      >
        <PencilLine />
      </button>
    </div>
  )
}

export function LookDialog() {
  const doc = useStudio((s) => s.doc)
  const multi = doc.formatVersion === '2.2'
  const full = multi && doc.otherLooks.length + 1 >= maxLooks
  const [first, setFirst] = useState(multi ? doc.activeLook.name : 'На каждый день')
  const [next, setNext] = useState(multi ? '' : 'На выход')
  const [rename, renaming] = useState(full)
  const [pending, confirm] = useState<NamedCopy>()
  const [removing, askRemoval] = useState<NamedProject>()
  const replacement = multi ? nextAfterRemoval(doc) : undefined
  const confirming = multi && removing === doc && replacement
  const { cancel, ask } = useLookFocus(confirming ? 'remove' : pending ? 'copy' : 'edit')
  const labels = multi ? displayLooks(doc) : []
  const label = (l: LookInfo) => (
    <>
      <bdi style={{ whiteSpace: 'pre-wrap' }}>{l.name}</bdi>
      {labels.find(({ id }) => id === l.id)?.suffix}
    </>
  )
  if (confirming) {
    const remove = () => {
      const current = get()
      if (current.busy || current.modal !== 'looks' || current.doc !== doc) return
      edit((draft) => {
        if (draft.formatVersion === '2.2') removeActiveLook(draft, doc.activeLook.id)
      })
      close()
    }
    return (
      <div className="stack">
        <h3 id="removeLookTitle">Удалить образ «{label(doc.activeLook)}»?</h3>
        <p>Откроется образ «{label(replacement)}». Остальные образы, карточка и портреты сохранятся.</p>
        <p>Вернуть удалённый образ можно с помощью Ctrl+Z.</p>
        <div className="row">
          <button
            ref={cancel}
            type="button"
            className="primary"
            autoFocus
            aria-describedby="removeLookTitle"
            onClick={() => askRemoval(undefined)}
          >
            Отмена
          </button>
          <div className="grow" />
          <button type="button" className="border" aria-describedby="removeLookTitle" onClick={remove}>
            <Trash2 />
            Удалить образ
          </button>
        </div>
      </div>
    )
  }
  if (pending)
    return (
      <div className="stack">
        <h3>Проверьте папку загрузок</h3>
        <p>
          Убедитесь, что новый файл .CltMProj появился в загрузках. Если загрузка не удалась, останьтесь
          в исходном проекте.
        </p>
        <div className="row">
          <button ref={cancel} className="border" onClick={close}>
            Остаться в исходном
          </button>
          <div className="grow" />
          <button
            className="primary"
            onClick={() => job('Открываю копию', () => openNamedCopy(pending))}
          >
            <Check />
            Копия скачана · открыть
          </button>
        </div>
      </div>
    )
  const values = multi
    ? lookList(doc).map((l) => (rename && l.id === doc.activeLook.id ? first : l.name))
    : [first]
  if (!rename) values.push(next)
  const names = values.map(normalizedName)
  const invalid = names.some((n) => !n)
    ? 'Введите название образа.'
    : new Set(names).size !== names.length
      ? 'Названия должны различаться.'
      : ''
  const submit = () => {
    if (invalid) return
    if (!multi)
      void job('Сохраняю копию', async () => {
        const saved = await saveNamedCopy(first, next)
        if (saved) confirm(saved)
      })
    else if (rename) {
      edit((d) => {
        if (d.formatVersion === '2.2') d.activeLook.name = first.trim()
      })
      close()
    } else void job('Копирую образ', () => duplicateLook(next))
  }
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      {multi ? (
        <>
          <div className="seg">
            <button
              type="button"
              className={!rename ? 'on' : ''}
              disabled={full}
              onClick={() => renaming(false)}
            >
              Копировать
            </button>
            <button type="button" className={rename ? 'on' : ''} onClick={() => renaming(true)}>
              Переименовать
            </button>
            <button
              type="button"
              ref={ask}
              disabled={!replacement}
              aria-describedby={replacement ? undefined : 'minimumLooks'}
              onClick={() => askRemoval(doc)}
            >
              Удалить образ…
            </button>
          </div>
          <p>
            Текущий образ: «{label(doc.activeLook)}».{' '}
            {full
              ? 'В этой версии можно хранить до ' + maxLooks + ' образов.'
              : 'Сейчас в проекте: ' + (doc.otherLooks.length + 1) + ' из ' + maxLooks + '.'}
          </p>
          {!replacement && (
            <p id="minimumLooks">В проекте 2.2 должно остаться не меньше двух образов.</p>
          )}
        </>
      ) : (
        <p>
          Второй образ начнётся с той же одежды. Посадку, слои, маски и цвета можно менять отдельно.
          Манекен, карточка и портреты останутся общими.
        </p>
      )}
      {(!multi || rename) && (
        <label>
          Текущий образ
          <input value={first} maxLength={lookNameLimit} onChange={(e) => setFirst(e.target.value)} />
        </label>
      )}
      {!rename && (
        <label>
          Название копии образа
          <input
            value={next}
            autoFocus
            placeholder="Например, для прогулки"
            maxLength={lookNameLimit}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
      )}
      {!multi && (
        <div className="copyNotice">
          <strong>Отдельный проект 2.2</strong>
          <p>
            Он включит все текущие правки. Прежние редакторы его не откроют. Сохраните копию под новым
            именем, не заменяя исходный файл.
          </p>
        </div>
      )}
      {invalid && (!multi || next || rename) && <small role="alert">{invalid}</small>}
      <div className="row">
        <button ref={cancel} type="button" className="border" onClick={close}>
          Отмена
        </button>
        <div className="grow" />
        <button className="primary" disabled={!!invalid}>
          {multi
            ? rename
              ? 'Переименовать образ'
              : 'Создать ещё один образ'
            : desktop
              ? 'Сохранить копию 2.2'
              : 'Скачать копию 2.2'}
        </button>
      </div>
    </form>
  )
}
