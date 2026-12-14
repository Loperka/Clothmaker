import { Check } from 'lucide-react'
import { job, openProjectCopy, set, type ProjectCopy } from './store'

// Keep Tab and Shift+Tab inside the active dialog, even after clicking text.
export function keepDialogFocus(dialog: Element) {
  const cycle = (e: KeyboardEvent) => {
    if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
    const controls = [
      ...dialog.querySelectorAll<HTMLElement>(
        'button:enabled, input:enabled, select:enabled, textarea:enabled, summary, a[href]',
      ),
    ].filter((el) => el.tabIndex >= 0 && el.getClientRects().length)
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
}

// A browser can request a download but cannot verify that it reached disk.
export function DownloadedCopy({
  pending,
  cancel,
}: {
  pending: ProjectCopy
  cancel?: React.Ref<HTMLButtonElement>
}) {
  return (
    <div className="stack">
      <h3>Проверьте папку загрузок</h3>
      <p>
        Убедитесь, что копия сохранилась отдельным файлом. Если загрузка не удалась, останьтесь в
        исходном проекте.
      </p>
      <p>
        Предложенное имя: <bdi style={{ overflowWrap: 'anywhere' }}>{pending.suggested}</bdi>
      </p>
      <div className="row">
        <button ref={cancel} autoFocus={!cancel} className="border" onClick={() => set({ modal: '' })}>
          Остаться в исходном
        </button>
        <div className="grow" />
        <button
          className="primary"
          onClick={() => job('Открываю копию', () => openProjectCopy(pending))}
        >
          <Check />
          Копия скачана · открыть
        </button>
      </div>
    </div>
  )
}
