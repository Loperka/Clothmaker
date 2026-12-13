// Фильтры показывают примеры употребления. Написание выбирает сам художник.
type Entry = {
  field: 'firstName' | 'familyName'
  spellings: string[]
  usage: string[]
  origin: string
  meaning: string
  sources: string[]
}
const behind = (slug: string) => 'https://www.behindthename.com/name/' + slug
const meertens = (name: string) => [
  'https://nvb.meertens.knaw.nl/verklaring/naam/' + name,
  behind(name.toLowerCase()),
]
const family = (surname: string) => ['https://www.familysearch.org/en/surname?surname=' + surname]
export const catalog: Entry[] = [
  {
    field: 'firstName',
    spellings: ['Артём', 'Artyom'],
    usage: ['Россия'],
    origin: 'Греческое имя Артемий (Artemios)',
    meaning: 'Связано с именем Артемиды. Его точное значение неизвестно.',
    sources: ['artyom', 'artemios', 'artemis'].map(behind),
  },
  {
    field: 'firstName',
    spellings: ['Anna', 'Анна'],
    usage: ['Нидерланды', 'Россия', 'Германия', 'Англия', 'Италия'],
    origin: 'Древнееврейское имя Ханна через греческий',
    meaning: 'Милость, благодать.',
    sources: meertens('Anna'),
  },
  {
    field: 'firstName',
    spellings: ['花', 'Хана', 'Hana', 'はな'],
    usage: ['Япония'],
    origin: 'Японское имя',
    meaning: 'При написании 花 означает «цветок». Для других иероглифов значение может отличаться.',
    sources: [behind('hana-3')],
  },
  {
    field: 'firstName',
    spellings: ['Sophia', 'София'],
    usage: ['Нидерланды', 'Греция', 'Германия', 'Англия'],
    origin: 'Греческое слово sophia',
    meaning: 'Мудрость.',
    sources: meertens('Sophia'),
  },
  {
    field: 'firstName',
    spellings: ['David', 'Давид'],
    usage: ['Нидерланды', 'Россия', 'Англия', 'Шотландия', 'Португалия'],
    origin: 'Древнееврейское имя',
    meaning: 'Вероятное значение — «любимый» или «друг».',
    sources: meertens('David'),
  },
  {
    field: 'firstName',
    spellings: ['Felix', 'Феликс'],
    usage: ['Нидерланды', 'Германия', 'Англия'],
    origin: 'Латинское слово felix',
    meaning: 'Счастливый, приносящий удачу.',
    sources: meertens('Felix'),
  },
  {
    field: 'familyName',
    spellings: ['Иванов', 'Ivanov'],
    usage: ['Россия', 'Болгария', 'Северная Македония'],
    origin: 'Славянская фамилия от имени Иван',
    meaning: 'Сын Ивана.',
    sources: ['https://surnames.behindthename.com/name/ivanov'],
  },
  {
    field: 'familyName',
    spellings: ['Smith', 'Смит'],
    usage: ['Англия', 'Шотландия'],
    origin: 'Среднеанглийское слово smith',
    meaning: 'Мастер по металлу, часто кузнец.',
    sources: family('Smith'),
  },
  {
    field: 'familyName',
    spellings: ['田中', 'Танака', 'Tanaka'],
    usage: ['Япония'],
    origin: 'Японская фамилия',
    meaning: 'При написании 田中 — «середина рисового поля».',
    sources: family('Tanaka'),
  },
  {
    field: 'familyName',
    spellings: ['Taylor', 'Тейлор'],
    usage: ['Англия', 'Шотландия', 'Ирландия'],
    origin: 'Профессиональная фамилия через французский и английский',
    meaning: 'Портной.',
    sources: family('Taylor'),
  },
  {
    field: 'familyName',
    spellings: ['Schneider', 'Шнайдер'],
    usage: ['Германия', 'Нидерланды', 'Ашкеназская традиция'],
    origin: 'Немецкая и ашкеназская традиции',
    meaning: 'Обычно указывает на работу портного.',
    sources: family('Schneider'),
  },
  {
    field: 'familyName',
    spellings: ['Silva', 'Силва'],
    usage: ['Португалия', 'Галисия', 'Италия'],
    origin: 'По названию местности',
    meaning: 'В одной из традиций связано со словом «лес».',
    sources: family('Silva'),
  },
]
export const usages = [...new Set(catalog.flatMap((item) => item.usage))].sort((a, b) =>
  a.localeCompare(b, 'ru'),
)
const normalized = (s: string) => s.normalize().toLowerCase().replaceAll('ё', 'е').trim()
export function findNames(query: string, field = '', usage = '') {
  const term = normalized(query)
  return catalog.filter(
    (e) =>
      (!field || field === e.field) &&
      (!usage || e.usage.includes(usage)) &&
      e.spellings.some((s) => normalized(s).includes(term)),
  )
}
