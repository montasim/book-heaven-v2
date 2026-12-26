import { strFromU8, unzipSync } from 'fflate'
import { ext } from './inputs.ts'
import { together, turned, writers } from './scan.ts'
import type { Chapter, LANGS } from './types.ts'

/* What a file says about itself. Runs in the browser, before the file is saved. */
export type Info = { title: string; author?: string; lang?: (typeof LANGS)[number]; narrator?: string; pages?: number; seconds?: number; chapters?: Chapter[]; /** an ebook that the reader cannot show */ broken?: boolean }

/** Larger ebooks are not read into memory; they get their name as title. */
const READ_MAX = 300_000_000
const LANG: Record<string, Info['lang']> = { en: 'English', bn: 'বাংলা', de: 'Deutsch', fr: 'Français', es: 'Español', ar: 'العربية' }
/** bytes a letter takes in a file, where it is not one */
const WIDTH: Record<string, number> = { bn: 3, ar: 2 }

export function titleFromName(name: string) {
  const t = name.replace(/\.[^.]+$/, '').trim()
  const s = t.replace(/\s/.test(t) ? /[_\s]+/g : /[_-]+/g, ' ').trim()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const plain = (s = '') =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, hex, dec, name) =>
      name ? { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name.toLowerCase() as 'lt'] : String.fromCodePoint(hex ? parseInt(hex, 16) : Number(dec)))
    .replace(/\s+/g, ' ')
    .trim()

export function epubInfo(bytes: Uint8Array): Partial<Info> {
  /* the sizes in the list of files say how much text there is, without unpacking it */
  let text = 0
  const read = (path: string) => {
    text = 0
    const got = unzipSync(bytes, {
      filter: (f) => {
        if (/\.x?html?$/i.test(f.name)) text += f.originalSize
        return f.name === path
      },
    })[path]
    return got ? strFromU8(got) : ''
  }
  const at = /<(?:\w+:)?rootfile\b[^>]*\bfull-path\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(read('META-INF/container.xml'))
  const opf = read(plain(at?.[1] ?? at?.[2]))
  const tag = (name: string) => plain(new RegExp(`<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)</`).exec(opf)?.[1])
  /* everyone who wrote it, not who drew or translated it */
  const others = new Set([...opf.matchAll(/<(?:\w+:)?meta\b([^>]*)>\s*([a-z]{3})\s*<\//g)].filter(([, a, role]) => /\bproperty\s*=\s*["']role["']/.test(a) && role !== 'aut').map(([, a]) => /\brefines\s*=\s*["']#([^"']+)/.exec(a)?.[1]))
  const names = [...opf.matchAll(/<(?:\w+:)?creator\b([^>]*)>([\s\S]*?)<\//g)].filter(([, a]) => !/\brole\s*=\s*["'](?!aut)/.test(a) && !others.has(/\bid\s*=\s*["']([^"']+)/.exec(a)?.[1] ?? '')).map(([, , x]) => plain(x)).filter(Boolean)
  const lang = tag('language').toLowerCase().split(/[-_]/)[0]
  return {
    title: tag('title'),
    author: names.length > 1 ? together(names.map(turned)) : names[0] || tag('creator'),
    lang: LANG[lang] ?? (lang && lang !== 'und' ? 'Other' : undefined),
    pages: Math.round(text / 1800 / (WIDTH[lang] ?? 1)) || undefined,
  }
}

async function pdfInfo(file: File): Promise<Partial<Info>> {
  const { loadPdf } = await import('./pdf.ts')
  const pdf = await loadPdf()
  const task = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const doc = await task.promise
    const { Title, Author } = (await doc.getMetadata()).info as { Title?: string; Author?: string }
    /* many programs leave the name of their own document here */
    return { title: Title && !/^(microsoft word|untitled)|\.\w{2,5}$/i.test(Title) ? Title : undefined, author: Author, pages: doc.numPages }
  } finally {
    await task.destroy()
  }
}

async function audioInfo(file: File): Promise<Partial<Info>> {
  const { parseBlob } = await import('music-metadata')
  const { common: c, format: f } = await parseBlob(file, { skipCovers: true, includeChapters: true })
  const author = c.albumArtist ?? c.artist ?? c.composers?.[0]
  return {
    /* the title is often that of a part */
    title: (c.album ?? c.title)?.replace(/\s*[([]unabridged[)\]]/i, ''),
    author,
    /* there is no tag for the reader: some name one, most use the composer */
    narrator: c.customTags?.find((x) => /narrat/i.test(x.name))?.value ?? c.composers?.find((x) => x !== author),
    seconds: f.duration && Math.round(f.duration),
    chapters: c.chapters?.map((x, i) => ({ title: x.title.trim().slice(0, 200) || `Chapter ${i + 1}`, at: Math.max(0, x.start / (x.timeScale ?? 1)) })),
  }
}

/** Never fails: what cannot be read is left out, and the title is then the name of the file. */
export async function fileInfo(file: File): Promise<Info> {
  const type = ext(file.name)
  let got: Partial<Info> = {}
  try {
    if (type !== 'epub' && type !== 'pdf') got = await audioInfo(file)
    else if (file.size < READ_MAX) {
      if (type === 'pdf') got = await pdfInfo(file)
      else {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const { openEpub } = await import('./epub.ts')
        try {
          openEpub(bytes)
        } catch {
          return { title: '', broken: true }
        }
        got = epubInfo(bytes)
      }
    }
  } catch {
    /* damaged or locked: the person fills it in */
  }
  return { ...got, title: got.title?.trim().slice(0, 300) || titleFromName(file.name), author: got.author?.trim().slice(0, 200), narrator: got.narrator?.trim().slice(0, 120) }
}

const letters = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '')
/** "Fyodor Dostoevsky" and "Dostoevsky, Fyodor" */
const surname = (s: string) => letters(s.split(',')[0].trim().split(/\s+/).pop()!)

/** Is this the same book? Case and punctuation do not matter; authors count only when both are known. */
export function sameBook(a: { title: string; author?: string }, b: { title: string; author?: string }) {
  const known = (x?: string) => writers(x ?? '').map(surname)
  const [p, q] = [known(a.author), known(b.author)]
  return !!letters(a.title) && letters(a.title) === letters(b.title) && (!p.length || !q.length || p.some((x) => q.includes(x)))
}
