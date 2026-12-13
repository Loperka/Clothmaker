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
const surname = (slug: string) => 'https://surnames.behindthename.com/name/' + slug
const nvb = (name: string, page = 'verklaring') =>
  'https://nvb.meertens.knaw.nl/' + page + '/naam/' + encodeURIComponent(name)
const meertens = (name: string) => [nvb(name), behind(name.toLowerCase())]
// Л. М. Щетинин, «Русские имена»: происхождение фамилий и словарь личных имён.
const shchetinin = 'https://azbyka.ru/otechnik/Spravochniki/russkie-imena/'
// Статистика употребления, а не источник этимологии.
const ons =
  'https://www.ons.gov.uk/peoplepopulationandcommunity/birthsdeathsandmarriages/livebirths/bulletins/babynamesenglandandwales/2021'
// П. Хэнкс: Dictionary of American Family Names, словарные статьи на FamilySearch.
const family = (name: string) => ['https://www.familysearch.org/en/surname?surname=' + name]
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
    field: 'firstName',
    spellings: ['Вера', 'Vera'],
    usage: ['Россия', 'Болгария', 'Нидерланды', 'Англия'],
    origin: 'Русский перевод греческого имени Пистис',
    meaning: 'Вера, доверие.',
    sources: ['https://azbyka.ru/days/menology/name/vera', behind('vera-1'), behind('pistis')],
  },
  {
    field: 'firstName',
    spellings: ['Надежда', 'Nadezhda'],
    usage: ['Россия', 'Болгария'],
    origin: 'Русский перевод греческого имени Элпис',
    meaning: 'Надежда.',
    sources: [shchetinin, behind('nadezhda'), behind('elpis')],
  },
  {
    field: 'firstName',
    spellings: ['Павел', 'Pavel'],
    usage: ['Россия', 'Болгария'],
    origin: 'Славянская форма латинского имени Paulus',
    meaning: 'Малый.',
    sources: [shchetinin, behind('pavel'), behind('paul')],
  },
  {
    field: 'firstName',
    spellings: ['Arthur', 'Артур'],
    usage: ['Англия', 'Нидерланды'],
    origin: 'Возможно, кельтское имя или форма римского Artorius',
    meaning: 'Точное значение неизвестно. По одной из версий, имя связано с кельтским словом «медведь».',
    sources: [...meertens('Arthur'), ons],
  },
  {
    field: 'firstName',
    spellings: ['George', 'Джордж'],
    usage: ['Англия'],
    origin: 'Английская форма греческого имени Георгиос',
    meaning: 'Земледелец.',
    sources: [behind('george'), ons],
  },
  {
    field: 'firstName',
    spellings: ['Lily', 'Лили'],
    usage: ['Англия'],
    origin: 'Английское название цветка, от латинского lilium',
    meaning: 'Лилия.',
    sources: [behind('lily'), ons],
  },
  {
    field: 'firstName',
    spellings: ['Daniël', 'Даниэль'],
    usage: ['Нидерланды'],
    origin: 'Нидерландская форма древнееврейского имени',
    meaning: '«Бог мне судья».',
    sources: [nvb('Daniël'), nvb('Daniël', 'populariteit')],
  },
  {
    field: 'firstName',
    spellings: ['Iris', 'Ирис'],
    usage: ['Нидерланды', 'Англия', 'Германия'],
    origin: 'Древнегреческое имя',
    meaning: '«Радуга». Так звали вестницу богов в греческих мифах.',
    sources: meertens('Iris'),
  },
  {
    field: 'firstName',
    spellings: ['Zoë', 'Зоэ'],
    usage: ['Нидерланды'],
    origin: 'Греческое слово zōē',
    meaning: 'Жизнь.',
    sources: [nvb('Zoë'), nvb('Zoë', 'populariteit')],
  },
  {
    field: 'firstName',
    spellings: ['桜', 'Сакура', 'Sakura', 'さくら'],
    usage: ['Япония'],
    origin: 'Японское имя',
    meaning: 'Знак 桜 означает «цветок вишни». То же имя можно записать и другими знаками.',
    sources: [behind('sakura')],
  },
  {
    field: 'firstName',
    spellings: ['光', 'Хикару', 'Hikaru', 'ひかる'],
    usage: ['Япония'],
    origin: 'Японское имя',
    meaning: '光 означает «свет». Хикару — одно из возможных чтений этого знака.',
    sources: [behind('hikaru')],
  },
  {
    field: 'firstName',
    spellings: ['雪', 'Юки', 'Yuki', 'ゆき'],
    usage: ['Япония'],
    origin: 'Японское имя',
    meaning: 'При написании 雪 значение имени — «снег». С другим знаком, 幸, Юки означает «счастье».',
    sources: [behind('yuki')],
  },
  {
    field: 'familyName',
    spellings: ['Иванов', 'Ivanov', 'Иванова', 'Ivanova'],
    usage: ['Россия', 'Болгария', 'Северная Македония'],
    origin: 'Славянская фамилия от имени Иван',
    meaning: 'Иванов — исторически «сын Ивана». Иванова — женская форма.',
    sources: [surname('ivanov'), surname('ivanova'), shchetinin],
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
  {
    field: 'familyName',
    spellings: ['Волков', 'Volkov', 'Волкова', 'Volkova'],
    usage: ['Россия'],
    origin: 'Русская фамилия от названия животного',
    meaning: 'В основе фамилии слово «волк».',
    sources: [shchetinin, surname('volkov'), surname('volkova')],
  },
  {
    field: 'familyName',
    spellings: ['Кузнецов', 'Kuznetsov', 'Кузнецова', 'Kuznetsova'],
    usage: ['Россия'],
    origin: 'Русская фамилия по ремеслу предка',
    meaning: 'От слова «кузнец» — мастер, который куёт металл.',
    sources: [shchetinin, surname('kuznetsov'), surname('kuznetsova')],
  },
  {
    field: 'familyName',
    spellings: ['Петров', 'Petrov', 'Петрова', 'Petrova'],
    usage: ['Россия', 'Болгария'],
    origin: 'Славянская фамилия от имени Пётр',
    meaning: 'Петров — исторически «сын Петра». Петрова — женская форма.',
    sources: [shchetinin, surname('petrov'), surname('petrova')],
  },
  {
    field: 'familyName',
    spellings: ['Green', 'Грин'],
    usage: ['Англия'],
    origin: 'Английская фамилия с несколькими объяснениями',
    meaning: 'Могла указывать на зелёную одежду или на дом у деревенской лужайки.',
    sources: family('Green'),
  },
  {
    field: 'familyName',
    spellings: ['Hill', 'Хилл'],
    usage: ['Англия'],
    origin: 'Английская фамилия, в том числе по месту жительства',
    meaning: 'По одной версии, так называли тех, кто жил на холме или рядом с ним.',
    sources: family('Hill'),
  },
  {
    field: 'familyName',
    spellings: ['Miller', 'Миллер'],
    usage: ['Англия', 'Шотландия'],
    origin: 'В английской и шотландской традициях — фамилия по занятию',
    meaning: 'Мельник.',
    sources: family('Miller'),
  },
  {
    field: 'familyName',
    spellings: ['Bakker', 'Баккер'],
    usage: ['Нидерланды'],
    origin: 'В нидерландской традиции — фамилия по занятию',
    meaning: 'Пекарь.',
    sources: family('bakker'),
  },
  {
    field: 'familyName',
    spellings: ['Jansen', 'Янсен'],
    usage: ['Нидерланды'],
    origin: 'В нидерландской традиции — от имени Jan',
    meaning: 'Сын Яна.',
    sources: [surname('jansen'), ...family('Jansen')],
  },
  {
    field: 'familyName',
    spellings: ['Visser', 'Виссер'],
    usage: ['Нидерланды'],
    origin: 'От средненидерландского слова visscher',
    meaning: 'Рыбак.',
    sources: family('Visser'),
  },
  {
    field: 'familyName',
    spellings: ['山田', 'Ямада', 'Yamada', 'やまだ'],
    usage: ['Япония'],
    origin: 'Японская фамилия',
    meaning: 'В написании 山田 сочетаются «гора» и «рисовое поле».',
    sources: [surname('yamada'), ...family('Yamada')],
  },
  {
    field: 'familyName',
    spellings: ['中村', 'Накамура', 'Nakamura', 'なかむら'],
    usage: ['Япония'],
    origin: 'Японская фамилия',
    meaning: 'В написании 中村 первый знак означает «середина», второй — «деревня».',
    sources: [surname('nakamura'), ...family('Nakamura')],
  },
  {
    field: 'familyName',
    spellings: ['佐藤', 'Сато', 'Satō', 'さとう'],
    usage: ['Япония'],
    origin: 'Японская фамилия с несколькими версиями происхождения',
    meaning: 'Значения знаков 佐 и 藤 — «помощь» и «глициния». Это не буквальный перевод фамилии.',
    sources: [surname('sato23'), ...family('Sato')],
  },
]
export const usages = [...new Set(catalog.flatMap((item) => item.usage))].sort((a, b) =>
  a.localeCompare(b, 'ru'),
)
// Снимаем диакритику только с латиницы: иначе й станет и, а だ превратится в た.
const normalized = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .replaceAll('ё', 'е')
    .replace(/([аеёиоуыэюя])\u0301/gu, '$1')
export function findNames(query: string, field = '', usage = '') {
  const term = normalized(query)
  return catalog.filter(
    (e) =>
      (!field || field === e.field) &&
      (!usage || e.usage.includes(usage)) &&
      e.spellings.some((s) => normalized(s).includes(term)),
  )
}
