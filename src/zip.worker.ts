import JSZip from 'jszip'
import { unzipSync } from 'fflate'
const MB = 1048576
self.onmessage = async ({ data: { pack, unpack } }) => {
  try {
    if (pack) {
      const zip = new JSZip()
      for (const [name, value] of Object.entries(pack) as [string, Blob | string][])
        zip.file(name, typeof value === 'string' ? value : await value.arrayBuffer(), {
          createFolders: false,
        })
      const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'STORE' })
      if (bytes.byteLength > 512 * MB) throw Error('Размер файла превышает 512 МиБ')
      self.postMessage({ bytes }, { transfer: [bytes] })
    } else {
      const names = new Set<string>()
      let total = 0
      const files = unzipSync(new Uint8Array(unpack), {
        filter: (f) => {
          if (
            names.has(f.name) ||
            names.size >= 10000 ||
            !/^((base|project|manifest)\.json|blobs\/[a-f0-9]{64}\.(png|webp)|blobs\/)$/.test(f.name)
          )
            throw Error('Недопустимый состав архива')
          names.add(f.name)
          total += f.originalSize
          if (
            total > 1024 * MB ||
            f.originalSize > 160 * MB ||
            (f.name.endsWith('json') && f.originalSize > 16 * MB)
          )
            throw Error('Слишком большой объём данных')
          return !f.name.endsWith('/')
        },
      })
      self.postMessage({ files }, { transfer: Object.values(files).map((v) => v.buffer as ArrayBuffer) })
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message })
  }
}
