import { startCover, startUpload } from './actions.ts'
import { MAX_BYTES, TYPES, ext } from './inputs.ts'
import type { FileKind } from './types.ts'

/** Why this file cannot be used, or null. */
export const refuse = (file: File, kind: FileKind) =>
  TYPES[ext(file.name)]?.kind !== kind ? (kind === 'ebook' ? 'Choose an EPUB or PDF file' : 'Choose an MP3, M4B or M4A file')
  : !file.size ? 'That file is empty'
  : file.size > MAX_BYTES ? 'That file is larger than 5 GB'
  : null

export const NOT_A_PICTURE = 'Choose a JPG, PNG or WebP picture'
/** Makes a picture small enough for a cover and sends it. Drawing it again also drops what a phone writes into a photo, like the place. */
export async function sendCover(file: File) {
  const pic = await createImageBitmap(file).catch(() => null)
  if (!pic) throw new Error(NOT_A_PICTURE)
  const part = Math.min(1, 800 / pic.width, 1200 / pic.height)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(pic.width * part))
  canvas.height = Math.max(1, Math.round(pic.height * part))
  const g = canvas.getContext('2d')!
  /* a JPEG has no see-through parts: they would turn black */
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(pic, 0, 0, canvas.width, canvas.height)
  const body = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.88))
  if (!body) throw new Error('That picture cannot be used')
  const { url, key } = await startCover({ data: { size: body.size } })
  const r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body })
  if (!r.ok) throw new Error('The upload stopped')
  return key
}

/** Sends a file to where files are kept and returns its key. `progress` gets 0 to 1. */
export async function sendFile(file: File, kind: FileKind, signal: AbortSignal, progress: (part: number) => void) {
  const { url, mime, key } = await startUpload({ data: { kind, name: file.name, size: file.size } })
  signal.throwIfAborted()
  /* fetch cannot tell how much has been sent */
  await new Promise<void>((done, fail) => {
    const x = new XMLHttpRequest()
    x.open('PUT', url)
    x.setRequestHeader('content-type', mime)
    x.upload.onprogress = (e) => progress(e.loaded / file.size)
    x.onload = () => (x.status < 300 ? done() : fail(new Error(`The server answered ${x.status}`)))
    x.onerror = x.onabort = () => fail(new Error('The upload stopped'))
    signal.addEventListener('abort', () => x.abort())
    x.send(file)
  })
  return key
}
