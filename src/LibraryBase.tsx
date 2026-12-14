import { useState } from 'react'
import { pick } from './App'
import { unpack } from './archive'
import { compatible } from './fit'
import type { BaseFile } from './models'
import { get, install, job, saveProject, set, useStudio } from './store'

export function LibraryBase() {
  const { base, doc, saved, downloaded, pendingLibrary: pack } = useStudio()
  const [chosen, choose] = useState<BaseFile>()
  const [error, fail] = useState('')
  if (!pack) return null
  const builtIn = compatible(pack, base)
  const target = builtIn ? base : chosen
  const dirty = doc !== saved
  const browse = () =>
    pick('.CltMBase', (file) => {
      if (get().pendingLibrary !== pack) return
      void job('Проверяю базу', async () => {
        choose(undefined)
        fail('')
        const fileBase = await unpack(await file.arrayBuffer())
        if (fileBase.kind !== 'base' || !compatible(pack, fileBase)) {
          fail('Файл не подходит. Выберите базу именно этой библиотеки.')
          return
        }
        choose(fileBase)
      })
    })
  return (
    <div className="stack" style={{ overflowWrap: 'anywhere' }}>
      <p>
        Библиотека «{pack.name}» не подходит к манекену «{doc.base.name}». При установке откроется новый
        пустой проект.
      </p>
      {!builtIn && (
        <>
          <p>
            Укажите файл базы от автора библиотеки. <br />
            <small style={{ userSelect: 'text' }}>
              ID базы: {pack.baseId} · схема {pack.layoutHash.slice(0, 8)}
            </small>
          </p>
          <button className="border" onClick={browse}>
            Выбрать .CltMBase
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {target && (
        <h3>
          Для нового проекта: {target.name} · {target.version}
        </h3>
      )}
      {dirty && (
        <>
          <p>
            {downloaded === doc
              ? 'Проверьте загрузки. Если проект сохранён, нажмите «Файл скачан».'
              : 'Сначала сохраните текущий проект. При отмене он останется открытым.'}
          </p>
          <button className="border" onClick={() => job('Сохраняю проект', () => saveProject(true))}>
            Сохранить как…
          </button>
        </>
      )}
      <div className="row">
        <button className="border" autoFocus onClick={() => set({ modal: '' })}>
          Отмена
        </button>
        <span className="grow" />
        <button
          className="primary"
          disabled={!target || dirty}
          onClick={() => target && job('Устанавливаю библиотеку', () => install(pack, target))}
        >
          Установить и начать новый проект
        </button>
      </div>
    </div>
  )
}
