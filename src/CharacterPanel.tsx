import { useState } from 'react'
import { BookOpen, ImagePlus, NotebookPen, Palette, ScanFace, Trash2, UserRound } from 'lucide-react'
import { pick } from './App'
import { Preview } from './Dialogs'
import { Asset } from './Asset'
import { edit, job, notify, set, useStudio } from './store'
import { raster, readPicture, register } from './images'
import { findNames, usages } from './nameCatalog'
import {
  descriptions,
  expressions,
  fullName,
  labels,
  nameLimit,
  textLimit,
  type Character,
  type Description,
  type Expression,
} from './character'
import './character.css'

const tabs = [
  ['Паспорт', UserRound],
  ['Внешность', Palette],
  ['Характер', NotebookPen],
  ['Эмоции', ScanFace],
] as const
const examples = {
  appearance: [
    ['Прямой силуэт', 'Плечи и бёдра близки по ширине.'],
    ['Округлый силуэт', 'В контуре преобладают мягкие дуги.'],
    ['Асимметричная стрижка', 'Пряди с одной стороны заметно длиннее.'],
    ['Веснушки', 'Мелкие точки на переносице и скулах.'],
  ],
  traits: [
    ['Наблюдательность', 'Замечает новую деталь в знакомой комнате.'],
    ['Решительность', 'Первым предлагает план и берётся за дело.'],
    ['Осторожность', 'Перед поездкой продумывает запасной маршрут.'],
    ['Заботливость', 'Оставляет другу последнюю порцию ужина.'],
  ],
}
const hints: Record<Description, string> = {
  notes: 'Роль в истории, занятие, привычки…',
  appearance: 'Силуэт, лицо, волосы, отличительные детали…',
  traits: 'Что замечают при знакомстве?',
  motivation: 'Конкретная цель',
  fear: 'Чего избегает?',
  stress: 'Что делает в трудный момент?',
  contradiction: 'Где поступки расходятся с намерениями?',
}
function update(field: Exclude<keyof Character, 'portraits'>, value: string) {
  edit((d) => {
    d.character[field] = value
  })
}
function TextField({ field }: { field: Description }) {
  const value = useStudio((s) => s.doc.character[field])
  return (
    <label className="profileField">
      {descriptions[field]}
      <textarea
        value={value}
        maxLength={textLimit}
        rows={field === 'appearance' ? 5 : 2}
        placeholder={hints[field]}
        onChange={(e) => update(field, e.target.value)}
      />
    </label>
  )
}
function Suggestions({ field }: { field: keyof typeof examples }) {
  const value = useStudio((s) => s.doc.character[field])
  return (
    <div className="profileGrid">
      {examples[field].map(([title, hint]) => (
        <button
          className="suggestion"
          key={title}
          onClick={() => {
            const result = [value.trimEnd(), title + '. ' + hint].filter(Boolean).join('\n')
            if (result.length > textLimit) return notify('Сократите описание, чтобы добавить пример.')
            update(field, result)
          }}
        >
          <strong>+ {title}</strong>
          <small>{hint}</small>
        </button>
      ))}
    </div>
  )
}
function Passport() {
  const c = useStudio((s) => s.doc.character)
  const [query, search] = useState(''),
    [field, choose] = useState(''),
    [region, filter] = useState('')
  const items = findNames(query, field, region)
  return (
    <>
      <div className="profileGrid">
        <label className="profileField">
          Имя
          <input
            maxLength={nameLimit}
            value={c.firstName}
            placeholder="Введите имя"
            onChange={(e) => update('firstName', e.target.value)}
          />
        </label>
        <label className="profileField">
          Фамилия
          <input
            maxLength={nameLimit}
            value={c.familyName}
            placeholder="Введите фамилию"
            onChange={(e) => update('familyName', e.target.value)}
          />
        </label>
      </div>
      <TextField field="notes" />
      <div className="row">
        <BookOpen />
        <h3>Справочник имён</h3>
        <small>{items.length}</small>
      </div>
      <div className="nameSearch">
        <input
          type="search"
          aria-label="Поиск в справочнике"
          placeholder="Поиск по написанию"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <select aria-label="Тип имени" value={field} onChange={(e) => choose(e.target.value)}>
          <option value="">Все записи</option>
          <option value="firstName">Имена</option>
          <option value="familyName">Фамилии</option>
        </select>
        <select aria-label="Где встречается" value={region} onChange={(e) => filter(e.target.value)}>
          <option value="">Где встречается</option>
          {usages.map((place) => (
            <option key={place}>{place}</option>
          ))}
        </select>
      </div>
      <div className="nameList">
        {!items.length && <p>Совпадений нет. Можно ввести любое имя вручную.</p>}
        {items.map(({ field, spellings, usage, meaning, origin, sources }) => (
          <article key={spellings[0]}>
            <div className="nameActions">
              <small>{field === 'firstName' ? 'Имя' : 'Фамилия'}</small>
              {spellings.map((name) => (
                <button
                  key={name}
                  className={c[field] === name ? 'accent' : 'border'}
                  aria-pressed={c[field] === name}
                  onClick={() => update(field, name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <p>{meaning}</p>
            <small>{origin}</small>
            <br />
            <small>
              <strong>Где встречается</strong> · {usage.join(', ')}
            </small>
            <details>
              <summary>Источники</summary>
              {sources.map((url) => (
                <code key={url}>{url}</code>
              ))}
            </details>
          </article>
        ))}
      </div>
      <small>Нажмите на написание, чтобы вставить его. Места употребления приведены для примера.</small>
    </>
  )
}
async function uploadPortrait(slot: Expression, file: File) {
  if (file.size > 16 * 1024 * 1024) throw Error('Размер портрета должен быть не больше 16 МиБ')
  const bytes = await file.arrayBuffer()
  const header = new DataView(bytes)
  const magic = bytes.byteLength >= 12 ? header.getUint32(0) : 0
  const mime =
    magic === 0x89504e47
      ? 'image/png'
      : magic === 0x52494646 && header.getUint32(8) === 0x57454250
        ? 'image/webp'
        : magic >>> 16 === 0xffd8
          ? 'image/jpeg'
          : ''
  if (!mime) throw Error('Для портрета нужен файл PNG, JPEG или WebP')
  const picture = new Blob([bytes], { type: mime })
  const canvas = await readPicture(picture)
  const ref = mime === 'image/jpeg' ? await raster(canvas) : await register(picture)
  edit((d) => {
    d.character.portraits[slot] = ref
  })
}
function Portraits() {
  const portraits = useStudio((s) => s.doc.character.portraits)
  return (
    <>
      <p>
        Загрузите свои рисунки в PNG, JPEG или WebP до 16 МиБ каждый. Можно оставить часть мест пустыми.
      </p>
      <div className="portraitGrid">
        {expressions.map((slot) => {
          const ref = portraits[slot]
          const name = labels[slot]
          return (
            <div className="portraitTile" key={slot}>
              <button
                aria-label={(ref ? 'Заменить ' : 'Загрузить ') + name}
                onClick={() =>
                  pick(
                    'image/png,image/webp,image/jpeg',
                    (file) => void job('Проверяю портрет', () => uploadPortrait(slot, file)),
                  )
                }
              >
                {ref ? (
                  <Asset asset={ref} alt={name} />
                ) : (
                  <>
                    <ImagePlus />
                    <small>Загрузить</small>
                  </>
                )}
              </button>
              <div className="row">
                <strong>{name}</strong>
                <span className="grow" />
                {ref && (
                  <button
                    className="mini"
                    aria-label={'Удалить ' + name}
                    onClick={() =>
                      edit((d) => {
                        delete d.character.portraits[slot]
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}
export function CharacterPanel() {
  const [tab, change] = useState(0)
  const doc = useStudio((s) => s.doc)
  const [scene] = useState(doc)
  const c = doc.character
  return (
    <div className="profileLayout">
      <section className="profilePortrait stack">
        <Preview doc={scene} view="front" />
        <div>
          <h2>{fullName(c) || 'Без имени'}</h2>
          <small>{Object.keys(c.portraits).length} из 6 портретов</small>
        </div>
        <button className="primary" onClick={() => set({ modal: 'sheet' })}>
          Лист персонажа
        </button>
        <button className="border" onClick={() => set({ modal: '' })}>
          К гардеробу
        </button>
        <small>Все изменения входят в проект. Сохраните его, чтобы перенести персонажа.</small>
      </section>
      <section className="profileContent stack">
        <div className="seg">
          {tabs.map(([title, Icon], i) => (
            <button
              key={title}
              aria-pressed={i === tab}
              className={i === tab ? 'on' : ''}
              onClick={() => change(i)}
            >
              <Icon />
              {title}
            </button>
          ))}
        </div>
        <div key={tab} className="stack profileBody">
          {tab === 0 && <Passport />}
          {tab === 1 && (
            <>
              <TextField field="appearance" />
              <p>Добавьте в заметки признаки для будущего рисунка. Сам манекен при этом не меняется.</p>
              <Suggestions field="appearance" />
            </>
          )}
          {tab === 2 && (
            <>
              <TextField field="traits" />
              <details>
                <summary>Примеры черт и поведения</summary>
                <Suggestions field="traits" />
              </details>
              <div className="profileGrid">
                <TextField field="motivation" />
                <TextField field="fear" />
                <TextField field="stress" />
                <TextField field="contradiction" />
              </div>
            </>
          )}
          {tab === 3 && <Portraits />}
        </div>
      </section>
    </div>
  )
}
