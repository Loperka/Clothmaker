import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import './styles.css'
import { App } from './App'
import { boot } from './store'
const root = createRoot(document.getElementById('root')!)
root.render(
  <div className="splash">
    <strong>Clothmaker</strong>Открываю гардероб…
  </div>,
)
boot()
  .then(() => root.render(<App />))
  .catch((e) => {
    console.error(e)
    root.render(
      <div className="splash">
        <strong>Не удалось открыть студию</strong>
        {e.message}
      </div>,
    )
  })
