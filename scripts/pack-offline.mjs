import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import JSZip from 'jszip'

const output = 'offline/Clothmaker-Offline.zip'
const archive = new JSZip()
// Фиксируем время записи, чтобы дата сборки не меняла контрольную сумму ZIP.
archive.file('Clothmaker.html', readFileSync('offline/index.html'), {
  date: new Date('1980-01-01T00:00:00Z'),
})
const zip = await archive.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
writeFileSync(output, zip)
console.log(output, zip.length, 'bytes, SHA-256', createHash('sha256').update(zip).digest('hex'))
