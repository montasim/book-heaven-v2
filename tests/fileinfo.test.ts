import { strToU8, zipSync } from 'fflate'
import { expect, test } from 'vitest'
import { epubInfo, sameBook, titleFromName } from '#/lib/fileinfo.ts'

const epub = (meta: string, text = '') =>
  zipSync({
    'META-INF/container.xml': strToU8('<container><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'OEBPS/book.opf': strToU8(`<package><metadata>${meta}</metadata></package>`),
    'OEBPS/one.xhtml': strToU8(text),
  })

test('details of an EPUB', () => {
  expect(epubInfo(epub('<dc:title id="t">Pride &amp;\n Prejudice &#8211; I</dc:title><dc:creator opf:role="aut">Jane Austen</dc:creator><dc:language>en-GB</dc:language>', 'a'.repeat(18000)))).toEqual({
    title: 'Pride & Prejudice – I', author: 'Jane Austen', lang: 'English', pages: 10,
  })
  expect(epubInfo(epub('<title>গীতাঞ্জলি</title><language>bn</language>', 'গ'.repeat(3600)))).toEqual({ title: 'গীতাঞ্জলি', author: '', lang: 'বাংলা', pages: 2 })
  expect(epubInfo(epub(''))).toEqual({ title: '', author: '', lang: undefined, pages: undefined })
  expect(epubInfo(epub('<dc:creator opf:role="aut">Pratchett, Terry</dc:creator><dc:creator>Neil Gaiman</dc:creator><dc:creator opf:role="trl">Jo Kay</dc:creator><dc:creator id="c4">Al Lee</dc:creator><meta refines="#c4" property="role" scheme="marc:relators">trl</meta>')).author).toBe('Terry Pratchett and Neil Gaiman')
  expect(() => epubInfo(strToU8('just some text'))).toThrow()
})

test('a title from a file name', () => {
  expect(['the-secret_garden.epub', 'Moby-Dick by Melville.pdf', 'dune.part.1.mp3'].map(titleFromName)).toEqual(['The secret garden', 'Moby-Dick by Melville', 'Dune.part.1'])
})

test('the same book', () => {
  const b = { title: 'Crime and Punishment', author: 'Fyodor Dostoevsky' }
  expect(sameBook({ title: 'crime and punishment!', author: 'Dostoevsky, Fyodor' }, b)).toBe(true)
  expect(sameBook({ title: 'Crime and Punishment' }, b)).toBe(true)
  expect(sameBook({ title: 'Crime and Punishment', author: 'Someone Else' }, b)).toBe(false)
  expect(sameBook({ title: 'Crime and Punishment', author: 'Someone Else, Fyodor Dostoevsky' }, b)).toBe(true)
  expect(sameBook({ title: '…' }, { title: '!' })).toBe(false)
})
