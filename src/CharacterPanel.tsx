import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  BookOpen,
  CircleHelp,
  ImagePlus,
  NotebookPen,
  Palette,
  PencilLine,
  Plus,
  ScanFace,
  SlidersHorizontal,
  Trash2,
  UserRound,
} from 'lucide-react'
import { pick } from './App'
import { Preview } from './Dialogs'
import { Asset } from './Asset'
import { FaceCaption, FacePicker } from './SketchFace'
import { edit, get, job, notify, set, useStudio } from './store'
import { raster, readPicture, register } from './images'
import { findNames, usages } from './nameCatalog'
import {
  emotionPreview,
  emotionSketch,
  intensities,
  sketchWidth,
  type EmotionIntensity,
  type EmotionMix,
} from './emotionSketches'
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
const sketchTitle = (slot: Expression, level: EmotionIntensity) =>
  slot === 'neutral' ? 'Покой' : level === 'normal' ? labels[slot] : variations[slot][level]

// A face selection changes examples only. This is the single point where an
// explicit choice can replace one portrait or fill the still-empty slots.
function applySketches(
  trigger: HTMLButtonElement,
  choice?: { slot: Expression; strength: EmotionIntensity | EmotionMix; complete?: () => void },
) {
  const { doc, currentSession, sketchFace } = get()
  const portraits = doc.character.portraits
  const slots = choice ? [choice.slot] : expressions.filter((slot) => !portraits[slot])
  if (!slots.length) return
  if (choice && portraits[choice.slot]) {
    const { slot, strength } = choice
    const title =
      typeof strength === 'string' ? 'эскизом «' + sketchTitle(slot, strength) + '»' : 'новым эскизом'
    if (!confirm('Заменить портрет «' + labels[slot] + '» ' + title + '?')) return
  }
  void job('Добавляю эскизы · Esc для отмены', async () => {
    let cancelled = false
    const cancel = (e: KeyboardEvent) => {
      if (e.key === 'Escape') cancelled = true
    }
    window.addEventListener('keydown', cancel)
    try {
      const refs = await Promise.all(
        slots.map((slot) => emotionSketch(slot, choice?.strength, sketchFace)),
      )
      // Never land a late result on another look, reopened document or tab.
      const now = get()
      if (
        cancelled ||
        !trigger.isConnected ||
        now.modal !== 'character' ||
        now.doc !== doc ||
        now.currentSession !== currentSession ||
        now.sketchFace !== sketchFace
      )
        return
      edit((d) => {
        slots.forEach((slot, i) => {
          const prior = d.character.portraits[slot]
          if (!prior || (choice && prior.hash !== refs[i].hash)) d.character.portraits[slot] = refs[i]
        })
      })
      choice?.complete?.()
    } finally {
      window.removeEventListener('keydown', cancel)
    }
  })
}

const parts = ['brows', 'eyes', 'mouth'] as const
const partNames = { brows: 'Брови', eyes: 'Глаза', mouth: 'Рот' }
const uniform = (level: EmotionIntensity): EmotionMix => ({ brows: level, eyes: level, mouth: level })

function ExpressionMixer({ close }: { close: () => void }) {
  const [slot, chooseSlot] = useState<Exclude<Expression, 'neutral'>>('joy')
  const [base, chooseBase] = useState<EmotionIntensity>('normal')
  const face = useStudio((s) => s.sketchFace)
  const [mix, adjust] = useState(() => uniform(base))
  const original = useRef<HTMLDivElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    original.current?.replaceChildren(emotionPreview(slot, base, sketchWidth, face))
  }, [slot, base, face])
  useLayoutEffect(() => {
    preview.current?.replaceChildren(emotionPreview(slot, mix, sketchWidth, face))
  }, [slot, mix, face])
  return (
    <>
      <div className="row mixTools">
        <button className="border" onClick={close}>
          <ArrowLeft />К эскизам
        </button>
        <span className="grow" />
        <label>
          Эмоция
          <select
            autoFocus
            value={slot}
            onChange={(e) => {
              chooseSlot(e.target.value as typeof slot)
              adjust(uniform(base))
            }}
          >
            {expressions
              .filter((s) => s !== 'neutral')
              .map((s) => (
                <option key={s} value={s}>
                  {labels[s]}
                </option>
              ))}
          </select>
        </label>
        <label>
          Основа
          <select
            value={base}
            onChange={(e) => {
              const level = e.target.value as EmotionIntensity
              chooseBase(level)
              adjust(uniform(level))
            }}
          >
            {intensities.map((level) => (
              <option key={level} value={level}>
                {sketchTitle(slot, level)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mixCompare">
        <figure>
          <div ref={original} />
          <figcaption>Основа: {sketchTitle(slot, base)}</figcaption>
        </figure>
        <figure>
          <div ref={preview} />
          <figcaption>Ваш вариант</figcaption>
        </figure>
      </div>
      {parts.map((part) => (
        <div key={part} className="row mixPart" role="group" aria-label={partNames[part]}>
          <strong>{partNames[part]}</strong>
          <div className="seg">
            {intensities.map((level) => (
              <button
                key={level}
                className={mix[part] === level ? 'on' : ''}
                aria-pressed={mix[part] === level}
                onClick={() => adjust({ ...mix, [part]: level })}
              >
                {levels[level]}
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="row">
        <button
          className="border"
          disabled={parts.every((p) => mix[p] === base)}
          onClick={() => adjust(uniform(base))}
        >
          Сбросить
        </button>
        <span className="grow" />
        <small>Пока это только предпросмотр.</small>
        <button
          className="primary"
          onClick={({ currentTarget }) =>
            applySketches(currentTarget, { slot, strength: mix, complete: close })
          }
        >
          Применить эскиз
        </button>
      </div>
    </>
  )
}
function SketchChoice({ slot, level }: { slot: Expression; level: EmotionIntensity }) {
  const preview = useRef<HTMLSpanElement>(null)
  const face = useStudio((s) => s.sketchFace)
  useLayoutEffect(() => {
    preview.current?.replaceChildren(emotionPreview(slot, level, 160, face))
  }, [slot, level, face])
  const title = sketchTitle(slot, level)
  return (
    <button
      className="sketchChoice"
      aria-label={'Эскиз: ' + title}
      onClick={({ currentTarget }) => applySketches(currentTarget, { slot, strength: level })}
    >
      <span ref={preview} aria-hidden="true" />
      {title}
    </button>
  )
}
function Portraits() {
  const [panel, show] = useState<'chart' | 'face' | 'mixer'>('chart')
  const customize = useRef<HTMLButtonElement>(null)
  const face = useRef<HTMLButtonElement>(null)
  const portraits = useStudio((s) => s.doc.character.portraits)
  function backToSketches() {
    show('chart')
    const trigger = panel === 'face' ? face : customize
    requestAnimationFrame(() => trigger.current?.focus())
  }
  if (panel === 'face') return <FacePicker close={backToSketches} />
  if (panel === 'mixer') return <ExpressionMixer close={backToSketches} />
  return (
    <>
      <div className="row sketchTools">
        <button className="border" ref={face} onClick={() => show('face')}>
          <ScanFace />
          Лицо эскизов
        </button>
        <button className="border" ref={customize} onClick={() => show('mixer')}>
          <SlidersHorizontal />
          Настроить эскиз
        </button>
        <span className="grow" />
        <button
          className="accent"
          disabled={expressions.every((slot) => !!portraits[slot])}
          onClick={({ currentTarget }) => applySketches(currentTarget)}
        >
          <PencilLine />
          Заполнить пустые места эскизами
        </button>
      </div>
      <FaceCaption />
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
        <small>Сохраните проект, чтобы перенести карточку и портреты.</small>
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
