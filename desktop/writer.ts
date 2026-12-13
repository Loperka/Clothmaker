import { basename, extname } from 'node:path'
import { writeFile, copyFile, link, rename, stat, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'

export function withExtension(file: string, extension: string) {
  return extname(file).toLowerCase() === extension.toLowerCase() ? file : file + extension
}

export async function writeAtomic(
  file: string,
  bytes: Uint8Array,
  backup = false,
  copyOf?: string,
  requireNew = false,
) {
  if (copyOf && basename(file).normalize().toLowerCase() === basename(copyOf).normalize().toLowerCase())
    throw Error('Для копии проекта выберите другое имя')
  const temp = file + '.' + randomUUID() + '.part'
  try {
    await writeFile(temp, bytes, { flush: true })
    if ((await stat(temp)).size !== bytes.byteLength) throw Error('Не удалось записать файл целиком')
    if (copyOf || requireNew) {
      // Публикуем готовые байты одним действием. Существующий путь нельзя заменить,
      // даже если файл появился после закрытия системного диалога.
      try {
        await link(temp, file)
      } catch (e: any) {
        if (e.code === 'EEXIST') throw Error('Файл уже существует. Выберите новое имя для копии.')
        throw Error('Не удалось записать копию без перезаписи. Выберите другую папку.')
      }
      return
    }
    if (backup)
      try {
        await copyFile(file, file + '.bak')
      } catch (e: any) {
        if (e.code !== 'ENOENT') throw e
      }
    await rename(temp, file)
  } finally {
    await unlink(temp).catch(() => {})
  }
}
