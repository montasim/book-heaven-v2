import { strToU8, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { follow, openEpub, plain } from '#/lib/epub.ts'

/* Cleaning a chapter (scripts, onerror) needs a real browser and is not tested here. */

const box = (opf: string) => `<container><rootfiles><rootfile full-path="${opf}" media-type="application/oebps-package+xml"/></rootfiles></container>`
const doc = (body: string) => `<html><head><title>x</title></head><body>${body}</body></html>`
const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])))

const book = {
  'META-INF/container.xml': box('OEBPS/pkg/book.opf'),
  'OEBPS/pkg/book.opf': `<opf:package><!-- <item id="b" href="wrong.xhtml"/> --><opf:manifest>
    <opf:item id="b" href="../text/second%20part.xhtml" media-type="application/xhtml+xml"/>
    <opf:item href='../text/one.xhtml' id='a' media-type='application/xhtml+xml'/>
    <opf:item id="gone" href="../text/gone.xhtml" media-type="application/xhtml+xml"/>
    <opf:item id="toc" href="../toc.ncx" media-type="application/x-dtbncx+xml"/>
  </opf:manifest><opf:spine toc="toc"><opf:itemref idref="a"/><opf:itemref idref="gone"/><opf:itemref idref="b"/><opf:itemref idref="nobody"/></opf:spine></opf:package>`,
  'OEBPS/toc.ncx': `<ncx><navPoint><navLabel><text>Salt &amp; Sea</text></navLabel><content src="text/second%20part.xhtml#start"/></navPoint></ncx>`,
  'OEBPS/text/one.xhtml': doc(`<h2>Chapter 1</h2><p>${'a'.repeat(1000)}</p><h2>Chapter&#160;2</h2>`),
  'OEBPS/text/second part.xhtml': doc(`<p>${'b'.repeat(3000)}</p>`),
  'OEBPS/img/a.png': 'picture',
}

test('reads the chapters in the order of the spine, from odd paths, without missing files', () => {
  const e = openEpub(zip(book))
  expect(e.sections.map((s) => s.path)).toEqual(['OEBPS/text/one.xhtml', 'OEBPS/text/second part.xhtml'])
  expect(e.sections[0].from).toBe(0)
  expect(e.sections[0].size + e.sections[1].size).toBeCloseTo(1)
  expect(e.sections[1].size).toBeGreaterThan(0.7)
  expect(e.sections[1].name).toBe('Salt & Sea')
  expect(e.file('OEBPS/img/a.png')).toEqual(strToU8('picture'))
  expect(e.file('nothing.png')).toBeUndefined()
})

test('a chapter without a name goes on with the one before', () => {
  expect(openEpub(zip({ ...book, 'OEBPS/toc.ncx': '' })).sections[1].name).toBe('Chapter 2')
})

test('says no to what is not a readable book', () => {
  const { 'META-INF/container.xml': _, ...bare } = book
  expect(() => openEpub(zip(bare))).toThrow()
  expect(() => openEpub(strToU8('not a zip'))).toThrow()
  expect(() => openEpub(zip({ ...book, 'META-INF/encryption.xml': '<enc:CipherReference URI="OEBPS/text/one.xhtml"/>' }))).toThrow()
})

test('follows links', () => {
  expect(follow('a b/c.xhtml', '../d%20e.xhtml#x%20y')).toEqual({ path: 'd e.xhtml', id: 'x y' })
  expect(follow('a/c.xhtml', '#n1')).toEqual({ path: 'a/c.xhtml', id: 'n1' })
  expect(follow('a/c.xhtml', 'https://example.com/')).toBe('https://example.com/')
  expect(follow('a/c.xhtml', '%E0%A4%A.xhtml')).toBeNull()
})

test('plain words', () => {
  expect(plain('<h2>C<small>HAPTER</small> 1<br/>A &amp; B&#x2014;C &#99999999999;</h2>').slice(0, 17)).toBe('CHAPTER 1 A & B—C')
})
