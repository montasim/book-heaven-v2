import type { BrowserMultiFormatReader } from '@zxing/browser'
import { isbn13 } from './isbn.ts'

/* Reading a book with the camera. */

/** The ISBN in what a code says: the digits themselves, or an address with the digits in it. */
export function isbnIn(text: string) {
  for (const [digits] of text.matchAll(/\d[\d-]*X?/gi)) {
    const isbn = isbn13(digits)
    if (isbn) return isbn
  }
  return null
}

/** The letters of a name only, to compare two ways of writing it. */
export const bare = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]|[\u0300-\u036f]/gu, '')
export const NOBODY = 'Unknown author'
const AFTER = /^(?:jr|sr|ph\.?\s?d|m\.?d|ii|iii|iv)\.?$/i
/** "Textbook Board": its "and" does not stand between two people */
const OFFICE = /(?:board|institute|council|association|society|university|press|department|ministry|বোর্ড|একাডেমি|একাডেমী|ফাউন্ডেশন|ইনস্টিটিউট|পরিষদ|সমিতি|বিশ্ববিদ্যালয়|মন্ত্রণালয়|বিভাগ)$/iu
/** Everyone who wrote a book, from the one line that names them: "A, B and C". shortcut: "Le Guin, Ursula K." counts as two people, a list of names per book would know better. */
export function writers(author: string) {
  if (author === NOBODY) return []
  const line = author.trim().normalize('NFC')
  /* one word and a comma: "Dostoevsky, Fyodor" is one person */
  if (/^[\p{Script=Latin}\p{M}'’-]+,[^,;&]+$/u.test(line) && !/\sand\s/i.test(line)) return [line]
  const all: string[] = []
  /* "Tolkien, J.R.R.; Lewis, C.S." */
  const between = line.includes(';') ? /;/ : OFFICE.test(line) ? /\s*[,&]\s*/ : /\s*[,&]\s*(?:(?:and|ও|এবং)\s+)?|\s+(?:and|ও|এবং)\s+/iu
  for (const name of line.split(between).map((x) => x.trim())) {
    if (AFTER.test(name) && all.length) all[all.length - 1] += `, ${name}`
    else if (bare(name) && !all.some((x) => bare(x) === bare(name))) all.push(name)
  }
  return all
}
/** The line for a list of names. "and", because "Homer, Robert Fagles" reads as one person. */
export function together(names: string[]) {
  /* a schoolbook may name twenty */
  const all = names.slice(0, 4).filter((_, i) => names.slice(0, i + 1).join(', ').length < 196)
  const last = all.pop()
  return all.length ? `${all.join(', ')}${/\p{Script=Latin}/u.test(all[0]) ? ' and' : ','} ${last}` : (last ?? names[0] ?? '').slice(0, 200)
}
/** "Pratchett, Terry" next to others would look like two people. */
export const turned = (name: string) => name.replace(/^([^,]+), ([^,]+)$/, (all, a: string, b: string) => (AFTER.test(b) ? all : `${b} ${a}`))
/** Whether two lines name someone in common; one library may know only the first writer. */
export const sameHand = (a: string, b: string) => bare(a) === bare(b) || writers(a).some((x) => writers(b).some((y) => bare(x) === bare(y)))
type Known = { title: string; author: string; isbn: string | null }
/** The same ISBN, or the same title and author however they are written. */
export const sameBook = (a: Known, b: Known) => (!!a.isbn && a.isbn === b.isbn) || (!!bare(a.title) && bare(a.title) === bare(b.title) && sameHand(a.author, b.author))

const words = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]{3,}/gu) ?? []
type Line = { text: string; confidence: number; height: number }
/** The largest words of a cover are its title and author; the small ones only confuse the search. */
export function largest(lines: Line[]) {
  const clear = lines.filter((l) => l.confidence > 50 && words(l.text).length)
  const tall = Math.max(...clear.map((l) => l.height))
  const top = new Set(clear.filter((l) => l.height > tall / 4).sort((a, b) => b.height - a.height).slice(0, 4))
  return clear.filter((l) => top.has(l)).map((l) => words(l.text).join(' ')).join(' ').slice(0, 150)
}
/** Whether a book from the search has a word that was on the cover. */
export const fits = (read: string, b: { title: string; author: string }) => {
  const seen = new Set(words(read))
  return words(`${b.title} ${b.author}`).some((w) => seen.has(w))
}

/** Shows the camera at the back in `video` and says whether there is one; the answer switches it off. */
export function openCamera(video: HTMLVideoElement, done: (ok: boolean) => void) {
  let left = false
  let stream: MediaStream | undefined
  const stop = () => stream?.getTracks().forEach((t) => t.stop())
  void (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } } })
      /* the person left before the camera was ready, another one may be in the video by now */
      if (left) return stop()
      video.srcObject = stream
      await video.play()
      if (!left) done(true)
    } catch {
      stop()
      if (!left) done(false)
    }
  })()
  return () => {
    left = true
    if (video.srcObject === stream) video.pause()
    stop()
  }
}

/** A still picture, not larger than needed. */
export async function picture(from: HTMLVideoElement | Blob, max = 1600) {
  const img = from instanceof Blob ? await createImageBitmap(from) : from
  const [w, h] = img instanceof HTMLVideoElement ? [img.videoWidth, img.videoHeight] : [img.width, img.height]
  const k = Math.min(1, max / Math.max(w, h, 1))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function codeReader(hard: boolean): Promise<BrowserMultiFormatReader> {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat: F, DecodeHintType: H }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
  const hints = new Map<number, unknown>([[H.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.QR_CODE]]])
  if (hard) hints.set(H.TRY_HARDER, true)
  return new BrowserMultiFormatReader(hints)
}
const readWith = (reader: BrowserMultiFormatReader, canvas: HTMLCanvasElement) => {
  try {
    return isbnIn(reader.decodeFromCanvas(canvas).getText())
  } catch {
    /* it throws when there is no code in the picture */
    return null
  }
}
/** The ISBN on a still picture. */
export const readCode = async (canvas: HTMLCanvasElement) => readWith(await codeReader(true), canvas)

/** Looks at the video until there is an ISBN in it; the answer makes it stop. */
export function watch(video: HTMLVideoElement, hit: (isbn: string) => void) {
  let on = true
  void (async () => {
    const reader = await codeReader(false)
    while (on) {
      const isbn = video.videoWidth ? readWith(reader, await picture(video, 1000)) : null
      if (on && isbn) return hit(isbn)
      await new Promise((r) => setTimeout(r, 150))
    }
  })()
  return () => {
    on = false
  }
}

/** The title and author as printed on the cover. shortcut: reads Latin letters only, add 'ben' or 'ara' to the languages for other covers. */
export async function readCover(canvas: HTMLCanvasElement) {
  const { default: tesseract } = await import('tesseract.js')
  /* without errorHandler it waits forever when the language data cannot be loaded */
  const worker = await new Promise<Awaited<ReturnType<typeof tesseract.createWorker>>>((ok, no) => void tesseract.createWorker('eng', undefined, { errorHandler: no }).then(ok, no))
  try {
    const { data } = await worker.recognize(canvas, {}, { blocks: true })
    const lines = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
    return largest(lines.map((l) => ({ text: l.text, confidence: l.confidence, height: l.bbox.y1 - l.bbox.y0 })))
  } finally {
    await worker.terminate()
  }
}
