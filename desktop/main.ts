import { app, BrowserWindow, dialog, ipcMain, clipboard, nativeImage } from 'electron'
import { join, extname, basename } from 'node:path'
import { readFile, mkdir, unlink, stat } from 'node:fs/promises'
import { withExtension, writeAtomic } from './writer'
let win: BrowserWindow | null = null
let active = '',
  loaded = false,
  canClose = false
// A reset invalidates both an open Save As dialog and a write already in progress.
let projectGeneration = 0
const fileArgs: string[] = []
const enqueue = (args: string[]) => {
  fileArgs.push(...args.filter((f) => /\.cltm(proj|lib|base)$/i.test(f)))
  void flush()
}
async function flush() {
  if (!loaded || !win) return
  while (fileArgs.length) {
    const file = fileArgs.shift()!
    try {
      if ((await stat(file)).size > 512 * 1048576) throw Error('Файл превышает 512 МиБ')
      win.webContents.send('external', basename(file), new Uint8Array(await readFile(file)))
    } catch (e) {
      dialog.showErrorBox('Открытие файла', String(e))
    }
  }
}
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  enqueue(process.argv.slice(1))
  app.on('second-instance', (_, args) => {
    if (win?.isMinimized()) win.restore()
    win?.focus()
    enqueue(args.slice(1))
  })
  app.whenReady().then(start)
}
app.on('window-all-closed', () => app.quit())
async function start() {
  const disk = join(app.getPath('userData'), 'studio-v2')
  await mkdir(disk, { recursive: true })
  win = new BrowserWindow({
    width: 1550,
    height: 940,
    minWidth: 990,
    minHeight: 680,
    backgroundColor: '#141418',
    title: 'Clothmaker',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  win.removeMenu()
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => e.preventDefault())
  let dirty = false
  win.on('close', (e) => {
    if (!canClose && dirty) {
      e.preventDefault()
      win?.webContents.send('closing')
    }
  })
  function handle(name: string, fn: (...args: any[]) => any) {
    ipcMain.handle(name, async (e, ...args) => {
      if (e.sender !== win?.webContents || e.senderFrame !== win.webContents.mainFrame)
        throw Error('Неверное окно')
      return fn(...args)
    })
  }
  const storagePath = (key: string) => {
    if (!/^(object-[a-f0-9]{64}|meta-[a-zA-Z0-9-]{1,140})$/.test(key)) throw Error('Недопустимый ключ')
    return join(disk, key)
  }
  handle('load', async (key) => {
    try {
      return new Uint8Array(await readFile(storagePath(key)))
    } catch (e: any) {
      if (e.code === 'ENOENT') return null
      throw e
    }
  })
  handle('put', (key, buf) => {
    if (!(buf instanceof Uint8Array)) throw Error('Неверные данные')
    return writeAtomic(storagePath(key), buf)
  })
  handle('forget', (key) => unlink(storagePath(key)).catch(() => {}))
  handle(
    'save',
    async (
      name: string,
      buf: Uint8Array,
      reuse: boolean,
      copyOf?: string,
      protectNewTarget?: boolean,
    ) => {
      if (!(buf instanceof Uint8Array) || !/^\.(cltmproj|cltmlib|cltmbase|png)$/i.test(extname(name)))
        throw Error('Тип файла не поддерживается')
      const project = /\.cltmproj$/i.test(name)
      const generation = projectGeneration
      const extension = extname(name).slice(1)
      let file = project && reuse && !copyOf ? active : ''
      const requireNew = project && !!protectNewTarget && !file
      if (!file) {
        const res = await dialog.showSaveDialog(win!, {
          defaultPath: basename(name),
          filters: [{ name: extension, extensions: [extension] }],
        })
        if (res.canceled || !res.filePath || (project && generation !== projectGeneration)) return false
        file = withExtension(res.filePath, '.' + extension)
      }
      await writeAtomic(file, buf, project, copyOf, requireNew)
      if (project) {
        // Do not reattach the previous file to the new document after an atomic write.
        if (generation !== projectGeneration) return false
        active = file
      }
      return true
    },
  )
  handle('photo', (buf) => {
    const img = nativeImage.createFromBuffer(Buffer.from(buf))
    if (img.isEmpty()) throw Error('Не удалось открыть фото')
    clipboard.writeImage(img)
  })
  handle('dirty', (flag) => {
    dirty = !!flag
  })
  handle('reset', () => {
    projectGeneration++
    active = ''
  })
  handle('ready', () => {
    loaded = true
    void flush()
  })
  handle('close', (discard?: boolean) => {
    if (dirty && discard !== true) return
    canClose = true
    win?.close()
  })
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL)
    await win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else await win.loadFile(join(__dirname, '../renderer/index.html'))
}
