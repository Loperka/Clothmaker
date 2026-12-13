import { contextBridge, ipcRenderer } from 'electron'
const send =
  (name: string) =>
  (...args: unknown[]) =>
    ipcRenderer.invoke(name, ...args)
const listen = (event: string) => (cb: (...args: unknown[]) => void) => {
  const f = (_: unknown, ...a: unknown[]) => cb(...a)
  ipcRenderer.on(event, f)
  return () => ipcRenderer.removeListener(event, f)
}
contextBridge.exposeInMainWorld('clothmakerAPI', {
  load: send('load'),
  put: send('put'),
  forget: send('forget'),
  save: send('save'),
  photo: send('photo'),
  reset: send('reset'),
  dirty: send('dirty'),
  close: send('close'),
  ready: send('ready'),
  onOpen: listen('external'),
  onClose: listen('closing'),
})
