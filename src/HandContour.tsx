import { useEffect, useRef, useState } from 'react'
import { unpack } from './archive'
import { compatible, roundedHands } from './fit'
import { ctx } from './images'
import type { BaseFile } from './models'
import { mannequin } from './render'
import { job, notify, saveHandCopy, useStudio, type ProjectCopy } from './store'
import roundedPath from './data/Forma-01-Rounded.CltMBase?url&inline'

// Only decode the optional artwork for the mannequin chooser, never on startup.
async function variant() {
  const next = await unpack(await (await fetch(roundedPath)).arrayBuffer())
  if (next.kind !== 'base' || !roundedHands(next)) throw Error('Не удалось открыть новый контур кистей.')
  return next
}

export function HandContour({ onCopy }: { onCopy: (pending: ProjectCopy) => void }) {
  const current = useStudio((s) => s.doc.base)
  const standard = useStudio((s) => s.base)
  const [target, setTarget] = useState<BaseFile>()
  const before = useRef<HTMLCanvasElement>(null)
  const after = useRef<HTMLCanvasElement>(null)
  const active = roundedHands(current)
  const available = !active && compatible(current, standard)
  useEffect(() => {
    if (!available) return
    let mounted = true
    void variant()
      .then(async (base) => {
        if (!mounted || !compatible(current, base)) return
        const [old, next] = await Promise.all([mannequin(current), mannequin(base)])
        if (!mounted || !before.current || !after.current) return
        // Same crop and scale of the actual rear hand on each known 1920 × 1080 layout.
        ctx(before.current).drawImage(old, 1754, 433, 100, 120, 0, 0, 100, 120)
        ctx(after.current).drawImage(next, 1754, 433, 100, 120, 0, 0, 100, 120)
        setTarget(base)
      })
      .catch((e) => {
        if (mounted) notify(e.message)
      })
    return () => {
      mounted = false
    }
  }, [current, available])
  if (active)
    return <p>Здесь выбран новый контур кистей. Команда «Новый проект» вернёт встроенную базу.</p>
  if (!available) return null
  return (
    <div className="row copyNotice handOption">
      <div>
        <canvas ref={before} width="100" height="120" />
        <small>Сейчас</small>
      </div>
      <div>
        <canvas ref={after} width="100" height="120" />
        <small>В копии</small>
      </div>
      <div className="grow">
        <strong>Кисти со спины · виден край большого пальца</strong>
        <p id="handNotice">
          Все образы и правки перейдут в копию. Сохраните её под новым именем, чтобы оставить исходник.
          Прежний редактор не откроет копию с одеждой «Контур».
        </p>
        <button
          className="accent"
          disabled={!target}
          aria-describedby="handNotice"
          onClick={() =>
            job('Сохраняю копию', async () => {
              if (!target) return
              const saved = await saveHandCopy(target)
              if (saved) onCopy(saved)
            })
          }
        >
          Сохранить копию с новым контуром кистей
        </button>
      </div>
    </div>
  )
}
