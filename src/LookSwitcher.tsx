import { useState } from 'react'
import { CopyPlus, Check, PencilLine } from 'lucide-react'
import { desktop } from './files'
import { lookList, lookNameLimit, maxLooks, normalizedName } from './looks'
import {
  edit,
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

export function LookSwitcher() {
  const d = useStudio((s) => s.doc)
  if (d.formatVersion === '2.1')
    return (
      <div className="row outfitBar">
        <button className="wide accent" onClick={manage}>
          <CopyPlus />
          Второй образ
        </button>
      </div>
    )
  return (
    <div className="row outfitBar">
      <select
        data-outfit=""
        aria-label="Текущий образ"
        title={d.activeLook.name}
        value={d.activeLook.id}
        onChange={(e) => switchLook(e.target.value)}
      >
        {lookList(d).map((l) => (
          <option key={l.id} value={l.id}>
            {l.name}
          </option>
        ))}
      </select>
      <button
        title="Настроить образы"
        aria-label="Настроить образы"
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
  if (pending)
    return (
      <div className="stack">
        <h3>Проверьте папку загрузок</h3>
        <p>
          Убедитесь, что новый файл .CltMProj появился в загрузках. Если загрузка не удалась, останьтесь
          в исходном проекте.
        </p>
        <div className="row">
          <button className="border" onClick={close}>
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
          </div>
          <p>
            Текущий образ: «{doc.activeLook.name}».{' '}
            {full
              ? 'В этой версии можно хранить до ' + maxLooks + ' образов.'
              : 'Сейчас в проекте: ' + (doc.otherLooks.length + 1) + ' из ' + maxLooks + '.'}
          </p>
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
        <button type="button" className="border" onClick={close}>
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
