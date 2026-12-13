import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  BookOpen,
  CircleHelp,
  ImagePlus,
  NotebookPen,
  Palette,
  PencilLine,
  Plus,
  ScanFace,
  Trash2,
  UserRound,
} from 'lucide-react'
import { pick } from './App'
import { Preview } from './Dialogs'
import { Asset } from './Asset'
import { edit, get, job, notify, set, useStudio } from './store'
import { raster, readPicture, register } from './images'
import { findNames, usages } from './nameCatalog'
import { emotionPreview, emotionSketch, intensities, type EmotionIntensity } from './emotionSketches'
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
function OptionRow({ name, info, children }: { name: string; info: ReactNode; children: ReactNode }) {
  const [shown, show] = useState(false)
  const id = useId()
  const row = useRef<HTMLLIElement>(null)
  useLayoutEffect(() => {
    if (shown) row.current?.scrollIntoView({ block: 'nearest' })
  }, [shown])
  return (
    <li ref={row}>
      <div className="row optionLine">
        <div className="optionChoices">{children}</div>
        <button
          className={shown ? 'mini accent' : 'mini'}
          aria-label={'Справка: ' + name}
          aria-expanded={shown}
          aria-controls={id}
          onClick={() => show(!shown)}
        >
          <CircleHelp />
        </button>
      </div>
      <div className="optionInfo" id={id} hidden={!shown}>
        {info}
      </div>
    </li>
  )
}
function Suggestions({ field }: { field: keyof typeof examples }) {
  const value = useStudio((s) => s.doc.character[field])
  return (
    <ul className="optionList" aria-label={'Примеры: ' + descriptions[field]}>
      {examples[field].map(([title, hint]) => (
        <OptionRow key={title} name={title} info={hint}>
          <button
            onClick={() => {
              const gap = value && !value.endsWith('\n') ? '\n' : ''
              const result = value + gap + title + '. ' + hint
              if (result.length > textLimit) return notify('Сократите описание, чтобы добавить пример.')
              update(field, result)
            }}
          >
            <Plus />
            {title}
          </button>
        </OptionRow>
      ))}
    </ul>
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
        <span className="grow" />
        <small>Нажмите на написание для выбора, на «?» для справки.</small>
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
      {!items.length && <p>Совпадений нет. Можно ввести любое имя вручную.</p>}
      <ul className="optionList nameList" aria-label="Имена и фамилии">
        {items.map(({ field, spellings, usage, meaning, origin, sources }) => (
          <OptionRow
            key={field + spellings[0]}
            name={spellings[0]}
            info={
              <>
                <p>{meaning}</p>
                <small>
                  {origin} · Где встречается: {usage.join(', ')}
                </small>
                <details>
                  <summary>Источники</summary>
                  {sources.map((url) => (
                    <code key={url}>{url}</code>
                  ))}
                </details>
              </>
            }
          >
            <small>{field === 'firstName' ? 'Имя' : 'Фамилия'}</small>
            {spellings.map((name) => (
              <button
                key={name}
                className={c[field] === name ? 'accent' : ''}
                aria-pressed={c[field] === name}
                onClick={() => update(field, name)}
              >
                {name}
              </button>
            ))}
          </OptionRow>
        ))}
      </ul>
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
const levels = { low: 'Сдержанно', normal: 'Обычно', high: 'Ярко' }
const variations = {
  joy: { low: 'Улыбка', high: 'Восторг' },
  anger: { low: 'Досада', high: 'Ярость' },
  sadness: { low: 'Хандра', high: 'Отчаяние' },
  fear: { low: 'Тревога', high: 'Ужас' },
  surprise: { low: 'Интерес', high: 'Изумление' },
}
function SketchChoice({ slot, level }: { slot: Expression; level: EmotionIntensity }) {
  const preview = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    preview.current?.replaceChildren(emotionPreview(slot, level))
  }, [slot, level])
  const name = labels[slot]
  const title = slot === 'neutral' ? 'Покой' : level === 'normal' ? name : variations[slot][level]
  async function choose() {
    const project = get().doc
    const original = project.character.portraits[slot]
    if (original && !confirm('Заменить портрет «' + name + '» эскизом «' + title + '»?')) return
    const ref = await emotionSketch(slot, level)
    if (get().doc !== project || original?.hash === ref.hash) return
    edit((d) => {
      d.character.portraits[slot] = ref
    })
  }
  return (
    <button
      className="sketchChoice"
      aria-label={'Эскиз: ' + title}
      onClick={() => void job('Добавляю эскиз', choose)}
    >
      <span ref={preview} aria-hidden="true" />
      {title}
    </button>
  )
}
function Portraits() {
  const portraits = useStudio((s) => s.doc.character.portraits)
  const empty = expressions.filter((slot) => !portraits[slot])
  async function fillSketches() {
    const project = get().doc
    const sketches = await Promise.all(empty.map((slot) => emotionSketch(slot)))
    if (get().doc !== project) return
    edit((d) => {
      empty.forEach((slot, i) => {
        d.character.portraits[slot] ??= sketches[i]
      })
    })
  }
  return (
    <>
      <div className="row">
        <button
          className="accent"
          disabled={!empty.length}
          onClick={() => void job('Добавляю эскизы', fillSketches)}
        >
          <PencilLine />
          Заполнить пустые места эскизами
        </button>
        <small className="grow">
          Выберите эскиз мимики для «Формы 01» или загрузите свой рисунок (PNG, JPEG или WebP до 16 МиБ).
        </small>
      </div>
      <table className="emotionChart" aria-label="Эскизы мимики">
        <thead>
          <tr>
            <th scope="col">В проекте</th>
            {intensities.map((level) => (
              <th scope="col" key={level}>
                {levels[level]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {expressions.map((slot) => {
            const ref = portraits[slot]
            const name = labels[slot]
            const action = ref ? 'Заменить' : 'Загрузить'
            return (
              <tr className="portraitTile" key={slot}>
                <th scope="row">
                  <div className="row">
                    <button
                      className="portraitPick"
                      aria-label={action + ' ' + name}
                      onClick={() =>
                        pick(
                          'image/png,image/webp,image/jpeg',
                          (file) => void job('Проверяю портрет', () => uploadPortrait(slot, file)),
                        )
                      }
                    >
                      <span className="portraitThumb">
                        {ref ? <Asset asset={ref} alt={name} /> : <ImagePlus />}
                      </span>
                      <span>
                        {name}
                        <small>{action}</small>
                      </span>
                    </button>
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
                </th>
                {intensities.map((level) => (
                  <td key={level}>
                    {(slot !== 'neutral' || level === 'normal') && (
                      <SketchChoice slot={slot} level={level} />
                    )}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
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
