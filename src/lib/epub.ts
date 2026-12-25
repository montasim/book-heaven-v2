import DOMPurify from 'dompurify'
import { unzipSync } from 'fflate'

/** One text file of the book; `from` and `size` are its share of the whole text, 0 to 1. */
export type Section = { path: string; html: string; from: number; size: number; /** the chapter it starts in */ name: string }
export type Epub = { sections: Section[]; letters: number; file: (path: string) => Uint8Array | undefined }

const utf8 = new TextDecoder()
const SIGNS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
/** The words without the tags. */
export const plain = (html: string) =>
  html
    .replace(/<br\b[^>]*>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    // "#x41" becomes 0x41 and "#65" becomes 065: Number reads both
    .replace(/&(#x?[\da-f]+|\w+);/gi, (all, e: string) => (e[0] === '#' ? String.fromCodePoint(Math.min(Number('0' + e.slice(1).toLowerCase()), 0x10ffff) || 32) : (SIGNS[e] ?? all)))
    .replace(/\s+/g, ' ')
    .trim()

const tags = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<(?:[\\w.-]+:)?${name}\\b([^>]*)>`, 'gi'))].map((m) => m[1])
const attr = (tag: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)
  return plain(m?.[1] ?? m?.[2] ?? '')
}

const INSIDE = 'http://book.invalid'
/** Where a link in the file `base` goes: a place inside the book, an address outside, or null. */
export function follow(base: string, href: string) {
  try {
    const u = new URL(href, `${INSIDE}/${base.split('/').map(encodeURIComponent).join('/')}`)
    return u.origin === INSIDE ? { path: decodeURIComponent(u.pathname.slice(1)), id: decodeURIComponent(u.hash.slice(1)) } : u.href
  } catch {
    return null
  }
}
const inside = (base: string, href: string) => {
  const to = follow(base, href)
  return to && typeof to === 'object' ? to.path : ''
}

/** Reads the order and the texts of a book. Pictures stay packed until a chapter needs them. */
export function openEpub(bytes: Uint8Array): Epub {
  const unzip = (paths: string[]) => {
    const want = new Set(paths)
    const got = unzipSync(bytes, { filter: (f) => want.has(f.name) })
    return (path: string) => (got[path] ? utf8.decode(got[path]) : '')
  }
  const opfPath = attr(tags(unzip(['META-INF/container.xml'])('META-INF/container.xml'), 'rootfile')[0] ?? '', 'full-path')
  const opf = unzip([opfPath])(opfPath).replace(/<!--[\s\S]*?-->/g, '')
  const items = new Map(tags(opf, 'item').map((t) => [attr(t, 'id'), { path: inside(opfPath, attr(t, 'href')), nav: /\bnav\b/.test(attr(t, 'properties')), ncx: attr(t, 'media-type') === 'application/x-dtbncx+xml' }]))
  const spine = [...new Set(tags(opf, 'itemref').map((t) => items.get(attr(t, 'idref'))?.path ?? ''))]
  const all = [...items.values()]
  const tocPath = (all.find((i) => i.nav) ?? all.find((i) => i.ncx))?.path ?? ''
  const LOCKS = 'META-INF/encryption.xml'
  const text = unzip([...spine, tocPath, LOCKS])

  const labels = new Map<string, string>()
  const label = (href: string, name: string) => {
    const path = inside(tocPath, href)
    if (path && plain(name) && !labels.has(path)) labels.set(path, plain(name))
  }
  const toc = text(tocPath)
  for (const m of (/<nav\b[^>]*\btoc\b[^>]*>[\s\S]*?<\/nav>/i.exec(toc)?.[0] ?? toc).matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) label(attr(m[1], 'href'), m[2])
  for (const m of toc.matchAll(/<(?:\w+:)?text>([^<]*)<\/(?:\w+:)?text>[\s\S]*?<(?:\w+:)?content\b([^>]*)>/gi)) label(attr(m[2], 'src'), m[1])

  let name = ''
  let sum = 0
  const sections = spine.filter((p) => text(p)).map((path) => {
    const html = text(path)
    const s = { path, html, from: sum, size: 0, name: labels.get(path) ?? name }
    const heads = html.match(/<h[1-3]\b[^>]*>[\s\S]*?<\/h[1-3]>/gi)
    name = plain(heads?.at(-1) ?? '') || s.name
    // a page with only a picture counts too
    s.size = Math.max(300, plain(html.replace(/<head\b[\s\S]*?<\/head>/i, '')).length)
    sum += s.size
    return s
  })
  // texts locked by a shop cannot be read here
  if (!sections.length || tags(text(LOCKS), 'CipherReference').some((t) => spine.includes(inside('', attr(t, 'URI'))))) throw new Error('Not a readable EPUB')
  for (const s of sections) [s.from, s.size] = [s.from / sum, s.size / sum]
  return { sections, letters: sum, file: (path) => unzipSync(bytes, { filter: (f) => f.name === path })[path] }
}

const VOID = 'area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr'
/** What comes before ids in a cleaned chapter, so a book cannot take over names of the site. */
export const ID = 'user-content-'

/** A chapter that is safe to show: no code, no styles, nothing from other sites. Browser only. `free` lets its pictures go. */
export function chapter(epub: Epub, s: Section) {
  const xml = new DOMParser().parseFromString(s.html, 'application/xhtml+xml')
  const body = !xml.querySelector('parsererror') && xml.querySelector('body')
  let html: string
  if (body) {
    const inert = document.implementation.createHTMLDocument()
    inert.body.append(...body.childNodes)
    html = inert.body.innerHTML
  } else html = s.html.replace(new RegExp(`<(?!(?:${VOID})\\b)([\\w:]+)([^<>]*)/>`, 'gi'), '<$1$2></$1>')

  const nodes = DOMPurify.sanitize(html, {
    RETURN_DOM_FRAGMENT: true,
    SANITIZE_NAMED_PROPS: true,
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    FORBID_TAGS: ['style', 'form', 'input', 'button', 'select', 'option', 'optgroup', 'datalist', 'textarea', 'fieldset', 'video', 'audio', 'source', 'track', 'picture', 'map', 'area', 'dialog', 'template', 'slot'],
    ALLOWED_ATTR: ['src', 'href', 'xlink:href', 'alt', 'title', 'id', 'name', 'lang', 'dir', 'width', 'height', 'colspan', 'rowspan', 'start', 'value', 'viewbox', 'preserveaspectratio', 'transform', 'd', 'x', 'y', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'x2', 'y1', 'y2', 'points', 'fill', 'stroke', 'stroke-width'],
  }) ?? document.createDocumentFragment()
  const urls: string[] = []
  for (const el of nodes.querySelectorAll('*')) {
    // a colour may hide an address: url(...)
    for (const a of ['fill', 'stroke']) if (/[\\(]/.test(el.getAttribute(a) ?? '')) el.removeAttribute(a)
    const link = el.getAttribute('src') ?? el.getAttribute('href') ?? el.getAttribute('xlink:href')
    for (const a of ['src', 'href', 'xlink:href']) el.removeAttribute(a)
    const tag = el.localName
    const to = link == null ? null : follow(s.path, link)
    if (tag === 'img' || tag === 'image') {
      const bytes = to && typeof to === 'object' && epub.file(to.path)
      if (!bytes) el.replaceWith(el.getAttribute('alt') ?? '')
      // an SVG opened on its own could run code as this site from a blob: address, not from a data: one
      else if (/\.svgz?$/i.test(to.path)) el.setAttribute(tag === 'img' ? 'src' : 'href', `data:image/svg+xml,${encodeURIComponent(utf8.decode(bytes))}`)
      else {
        const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>]))
        urls.push(url)
        el.setAttribute(tag === 'img' ? 'src' : 'href', url)
      }
    } else if (tag === 'a' && to) {
      if (typeof to === 'object') {
        el.setAttribute('href', '#')
        el.setAttribute('data-to', JSON.stringify(to))
      } else if (/^(https?|mailto):/.test(to)) {
        el.setAttribute('href', to)
        el.setAttribute('target', '_blank')
        el.setAttribute('rel', 'noopener noreferrer')
      }
    }
  }
  return { nodes, free: () => urls.forEach((u) => URL.revokeObjectURL(u)) }
}
