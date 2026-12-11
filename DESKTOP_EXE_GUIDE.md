# Сборка Clothmaker v1.0.4 в Windows `.EXE`

Проект полностью настроен для сборки настольного приложения Windows через **Electron + electron-builder**:

- `electron/main.cjs` — главный процесс Electron (окно 1440×900, тёмный фон `#18181C`, загрузка `dist/index.html`).
- `electron/preload.cjs` — изолированный preload-мост (`contextIsolation: true`).
- `electron-builder.json` — конфигурация сборки NSIS-установщика и Portable `.exe`.
- `vite.config.ts` — относительные пути (`base: './'`) для автономной работы без локального сервера.

## Команды сборки (Windows / Node.js 20+)

1. Установите зависимости проекта (и локальные dev-пакеты Electron для оффлайн-сборки):
```bash
npm install
npm install -D electron electron-builder
```

2. Соберите установщик NSIS + Portable `.exe`:
```bash
npm run build:exe
```

Или только переносимый одиночный `.exe` без установки:
```bash
npm run build:exe:portable
```

Готовые `.exe` файлы появятся в папке `release/`:
- `Clothmaker-1.0.4-x64-nsis.exe` (установщик с ярлыком на рабочем столе)
- `Clothmaker-1.0.4-Portable.exe` (портативная версия)

## Автоматическая сборка `.EXE` в облаке через GitHub Actions (без установки Node.js)

В проект добавлен готовый workflow `.github/workflows/build-exe.yml`:

1. Загрузите проект в любой репозиторий на GitHub (ветка `main` или `master`).
2. Перейдите во вкладку **Actions** → **Build Windows EXE** (запустится автоматически при пуше или кнопкой **Run workflow**).
3. Через 2–3 минуты откройте завершённый запуск и скачайте архив **Clothmaker-Windows-EXE** из блока **Artifacts** — внутри будут оба файла (`Clothmaker-1.0.4-x64-nsis.exe` и `Clothmaker-1.0.4-Portable.exe`).
4. При создании тега вида `v1.0.4` оба `.exe` также автоматически прикрепятся к GitHub Release.

