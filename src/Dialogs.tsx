import { Asset } from './Asset'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { X, Download, Plus, Trash2, Undo2 } from 'lucide-react'
import {
  dismissRecovery,
  confirmDownload,
  type ProjectCopy,
  edit,
  get,
  job,
  keyFor,
  notify,
  replace,
  saveArchive,
  saveProject,
  set,
  toggle,
  uninstall,
  useStudio,
} from './store'
import { ctx } from './images'
import { sheet, template, mood } from './export'
import { desktop } from './files'
import { directions, names } from './geometry'
import { compose, mannequin, type Mode } from './render'
import type { View, ProjectFile } from './models'
import { openPicker } from './App'
import { Creator, BaseEditor } from './Creator'
import { CharacterPanel } from './CharacterPanel'
import { SheetExport } from './SheetExport'
import { CompareLooks } from './CompareLooks'
import { LookDialog } from './LookSwitcher'
import { DownloadedCopy, keepDialogFocus } from './CopyDialog'
import { compatible } from './scene'
import { LibraryBase } from './LibraryBase'
const close = () => set({ modal: '' })
const titles = {
  character: 'Персонаж',
  sheet: 'Экспорт',
  base: 'Манекен',
  creator: 'Создание библиотеки',
  export: 'Экспорт',
  library: 'Библиотеки',
  libraryBase: 'Нужен другой манекен',
  help: 'Работа в студии',
  close: 'Сохранить изменения?',
  recover: 'Резервные копии',
  rename: 'Название проекта',
  looks: 'Образы персонажа',
  '': '',
}
export function Preview({
  doc,
  body = false,
  mode = 'color',
  view,
  clothes,
}: {
  doc: ProjectFile
  body?: boolean
  mode?: Mode
  view?: View
  clothes?: 'all' | 'cut'
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let mounted = true
    void (body ? mannequin(doc.base) : compose(doc, mode, view, clothes))
      .then((c) => {
        if (mounted && ref.current) {
          const a = ref.current
          a.width = c.width
          a.height = c.height
          ctx(a).drawImage(c, 0, 0)
        }
      })
      .catch((e) => notify(e.message))
    return () => {
      mounted = false
    }
  }, [doc, body, mode, view, clothes])
  return (
    <div className="preview bg0">
      <canvas ref={ref} />
    </div>
  )
}
function Export() {
  const { doc, view } = useStudio()
  const [kind, pick] = useState(get().modal === 'sheet' ? 'character' : 'look'),
    [target, show] = useState(view),
    [mode, color] = useState<Mode>('color'),
    [cut, mask] = useState(true)
  const v = target === 'all' ? undefined : target,
    clothes = kind === 'clothes' ? (cut ? 'cut' : 'all') : undefined
  const normal = ['look', 'clothes'].includes(kind),
    size =
      kind === 'mood'
        ? { width: 3200, height: 2200 }
        : normal && v
          ? doc.base.views[v].rect
          : doc.base.canvas
  const go = () =>
    job('Подготовка файла', async () => {
      const done =
        kind === 'base'
          ? await saveArchive(doc.base)
          : kind === 'template'
            ? await template(doc)
            : kind === 'mood'
              ? await mood(doc)
              : await sheet(doc, v, mode, clothes)
      if (done) {
        close()
        notify('Экспорт завершён')
      }
    })
  const picker = (
    <>
      {doc.formatVersion === '2.2' && !['template', 'base'].includes(kind) && (
        <h3>Образ: {doc.activeLook.name}</h3>
      )}
      <select aria-label="Что экспортировать" value={kind} onChange={(e) => pick(e.target.value)}>
        <option value="look">Образ • PNG</option>
        <option value="character">Лист персонажа • PNG</option>
        <option value="clothes">Только одежда • PNG</option>
        <option value="mood">Лист референсов • PNG</option>
        <option value="template">Шаблон для рисования • PNG</option>
        <option value="base">База с разметкой • .CltMBase</option>
      </select>
    </>
  )
  if (kind === 'character')
    return (
      <div className="stack">
        {picker}
        <SheetExport doc={doc} />
      </div>
    )
  return (
    <div className="stack">
      {picker}
      {normal && (
        <div className="row">
          <select value={target} onChange={(e) => show(e.target.value as View | 'all')}>
            <option value="all">Все ракурсы</option>
            {directions.map((n) => (
              <option key={n} value={n}>
                {names[n]}
              </option>
            ))}
          </select>
          <select value={mode} onChange={(e) => color(e.target.value as Mode)}>
            <option value="color">В цвете</option>
            <option value="tone">ЧБ / Тон</option>
            <option value="silhouette">Силуэт</option>
          </select>
        </div>
      )}
      {kind === 'clothes' && (
        <label className="row">
          <input type="checkbox" checked={cut} onChange={(e) => mask(e.target.checked)} />
          Скрыть части за телом
        </label>
      )}
      <Preview
        doc={doc}
        body={kind === 'template' || kind === 'base'}
        mode={normal ? mode : 'color'}
        view={normal ? v : undefined}
        clothes={clothes}
      />
      {kind === 'mood' && (
        <p>На лист добавятся палитра и фотографии видимых вещей, до восьми фото на страницу.</p>
      )}
      <div className="row">
        <small>
          {size.width} × {size.height} px
        </small>
        <span className="grow" />
        <button className="primary" onClick={go}>
          <Download />
          Сохранить {kind === 'base' ? 'базу' : 'PNG'}
        </button>
      </div>
    </div>
  )
}
export function Dialogs() {
  const { doc, modal, recovery, packs, prefs, starter, busy, currentSession } = useStudio()
  const [name, rename] = useState(doc.name)
  const [hand, downloaded] = useState<ProjectCopy>()
  const pending =
    modal === 'base' && hand?.source.doc === doc && hand.source.currentSession === currentSession
      ? hand
      : undefined
  const ref = useRef<HTMLDivElement>(null)
  const entered = useRef('')
  useLayoutEffect(() => {
    // LookDialog owns its changing confirmation steps; CompareLooks is native.
    const dialog = ref.current
    if (!dialog || busy || modal === 'looks') return
    // After a busy operation, job() restores the field the artist was editing.
    if (entered.current !== modal && !dialog.contains(document.activeElement))
      dialog.querySelector<HTMLButtonElement>('.dialogTitle .icon')?.focus({ preventScroll: true })
    entered.current = modal
    return keepDialogFocus(dialog)
  }, [modal, busy])
  if (modal === 'compare')
    return doc.formatVersion === '2.2' ? <CompareLooks doc={doc} close={close} /> : null
  return (
    <div
      className="veil"
      inert={!!busy}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && modal !== 'creator' && modal !== 'base') {
          // Don't let the backdrop blur the restored trigger.
          e.preventDefault()
          close()
        }
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={titles[modal]}
        className={'dialog ' + modal}
      >
        <div className="dialogTitle row">
          <h2>{titles[modal]}</h2>
          <span className="grow" />
          {modal !== 'looks' && !pending && get().downloaded === doc && get().saved !== doc && (
            <button className="accent" onClick={() => job('Подтверждение', confirmDownload)}>
              Файл скачан
            </button>
          )}
          <button className="icon" title="Закрыть" autoFocus={modal === 'base'} onClick={close}>
            <X />
          </button>
        </div>
        <div className="inside">
          {(modal === 'export' || modal === 'sheet') && <Export />}
          {modal === 'character' && <CharacterPanel />}
          {modal === 'looks' && <LookDialog />}
          {modal === 'rename' && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                if (!name.trim()) return
                edit((d) => {
                  d.name = name.trim()
                })
                close()
              }}
            >
              <input autoFocus value={name} onChange={(e) => rename(e.target.value)} maxLength={89} />
              <button className="primary">Готово</button>
            </form>
          )}
          {modal === 'libraryBase' && <LibraryBase />}
          {modal === 'library' && (
            <div className="stack">
              {packs.map((p) => {
                const k = keyFor(p)
                return (
                  <div key={k} className="row pack">
                    <input
                      type="checkbox"
                      title="Показывать в гардеробе"
                      checked={!prefs.off.includes(k)}
                      onChange={() => toggle('off', k)}
                    />
                    <Asset asset={p.preview} />
                    <div className="grow">
                      <h3>{p.name}</h3>
                      <small>
                        {p.author.name} · {p.version} · {p.items.length} шт.
                        {!compatible(p, doc.base) && ' · Нужна другая база'}
                      </small>
                    </div>
                    <button
                      className="icon"
                      title="Сохранить библиотеку"
                      onClick={() => job('Упаковываю', () => saveArchive(p))}
                    >
                      <Download />
                    </button>
                    <button
                      className="icon"
                      disabled={p === starter}
                      title="Удалить библиотеку"
                      onClick={() => job('Обновляю гардероб', () => uninstall(p))}
                    >
                      <Trash2 />
                    </button>
                  </div>
                )
              })}
              <button className="border" onClick={() => openPicker('.CltMLib')}>
                <Plus />
                Импорт .CltMLib
              </button>
            </div>
          )}
          {modal === 'recover' && (
            <div className="stack">
              {!recovery.length && (
                <p>
                  Здесь появятся последние автокопии. Первая создаётся через две секунды после правки.
                </p>
              )}
              {recovery.map(({ doc: r, copyOf, sourceFile }, j) => (
                <div className="row pack" key={j}>
                  <div className="grow">
                    <h3>{r.name}</h3>
                    <small>
                      {new Date(r.savedAt).toLocaleString('ru')} ·{' '}
                      {r.formatVersion === '2.2'
                        ? 'Образов: ' + (r.otherLooks.length + 1) + ' · ' + r.activeLook.name
                        : r.instances.length + ' слоёв'}{' '}
                      · {Object.keys(r.character.portraits).length} портретов
                    </small>
                  </div>
                  <button
                    className="border"
                    onClick={() => {
                      if (get().doc === get().saved || confirm('Заменить текущую сцену?'))
                        replace(r, true, copyOf, { sourceFile })
                    }}
                  >
                    <Undo2 />
                    Восстановить
                  </button>
                </div>
              ))}
              <button
                onClick={() => {
                  void dismissRecovery('all')
                  close()
                }}
              >
                Продолжить без восстановления
              </button>
            </div>
          )}
          {modal === 'close' && (
            <div className="stack">
              <p>Проект «{doc.name}» содержит несохранённые изменения.</p>
              <div className="row">
                <button
                  onClick={() =>
                    job('Закрываю', async () => {
                      await dismissRecovery()
                      if (get().doc === doc && get().currentSession === currentSession)
                        await desktop?.close(true)
                    })
                  }
                >
                  Не сохранять
                </button>
                <button onClick={close}>Отмена</button>
                <button
                  className="primary"
                  onClick={() =>
                    job('Сохраняю', async () => {
                      if (
                        (await saveProject()) &&
                        get().doc === doc &&
                        get().saved === doc &&
                        get().currentSession === currentSession
                      )
                        await desktop?.close()
                    })
                  }
                >
                  Сохранить
                </button>
              </div>
            </div>
          )}
          {modal === 'creator' && <Creator />}
          {modal === 'base' &&
            (pending ? (
              !busy && <DownloadedCopy pending={pending} />
            ) : (
              <BaseEditor onCopy={downloaded} />
            ))}
          {modal === 'help' && (
            <div className="stack helptext">
              <h3>Примерка</h3>
              <p>
                Левая кнопка добавляет копию, правая снимает верхнюю. Щёлкните вещь на рисунке, чтобы
                показать рамку. Потяните угол для масштаба или круг над рамкой для поворота.
              </p>
              <h3>Другой костюм того же персонажа</h3>
              <p>
                В гардеробе нажмите «Второй образ» и сохраните отдельную копию 2.2. Переключайте костюмы
                над поиском одежды. Для следующего варианта нажмите на карандаш и выберите «Копировать».
                Чтобы увидеть два костюма рядом, нажмите кнопку с двумя колонками у звезды. Если образов
                больше двух, лишний можно удалить через карандаш. Ctrl+N начинает новый проект с пустой
                карточкой.
              </p>
              <h3>Посадка и перекрытия</h3>
              <p>
                Значок цепочки над холстом связывает посадку в разных ракурсах. Перетаскивание целой вещи
                и кнопки «Выше» и «Ниже» меняют порядок, но не переносят вещь через манекен.
              </p>
              <p>
                Если на ракурс приходится не больше одной детали и все детали по одну сторону тела, в
                обычном списке доступна кнопка «За телом» или «Перед телом». Она ставит выбранную вещь
                рядом со строкой «Манекен» сразу во всех её ракурсах. Ctrl+Z вернёт прежний порядок.
              </p>
              <p>
                Чтобы перенести одну деталь за тело или обратно, нажмите «Показать детали и порядок» под
                списком слоёв. Перетащите строку детали через строку «Манекен». Для заправки рубашки
                используйте «Маску перекрытия» в свойствах.
              </p>
              <h3>Своя библиотека</h3>
              <p>
                В «Экспорте» выберите шаблон. Нарисуйте одежду на прозрачном слое того же размера,
                выключите манекен и сохраните PNG. Откройте «Создать пак». Фотографии добавляются на
                этапе создания вещи.
              </p>
              <hr />
              {[
                ['Ctrl S / Ctrl Shift S', 'Сохранить / Сохранить как'],
                ['Ctrl O / Ctrl N', 'Открыть файл / Новый проект'],
                ['Ctrl Z / Ctrl Y', 'Отменить / Повторить'],
                ['S / V / H', 'Силуэт / Тон / Отражение'],
                ['Tab / Esc', 'Панели / Выйти из режима'],
                ['Колесо / Пробел + ЛКМ', 'Масштаб / Панорама'],
                ['Стрелки / Shift', 'Сдвиг на 1 или 10 пикселей'],
              ].map(([k, l]) => (
                <div key={k} className="row">
                  <kbd>{k}</kbd>
                  <span className="grow" />
                  {l}
                </div>
              ))}
              <small>Clothmaker 1.0 beta 1 · Локальная студия</small>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
