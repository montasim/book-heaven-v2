import { PDFDataRangeTransport, getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { expect, test } from 'vitest'

GlobalWorkerOptions.workerSrc = new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url).href

/** Pages of 50 KB each, in one list; page n is 100 + n wide. `damaged`: the file says the wrong place for that page. */
function book(pages: number, damaged = 0) {
  let s = '%PDF-1.4\n'
  const at: number[] = []
  const add = (body: string) => {
    at.push(s.length)
    s += `${at.length} 0 obj\n${body}\nendobj\n`
  }
  add('<</Type/Catalog/Pages 2 0 R>>')
  add(`<</Type/Pages/Count ${pages}/Kids[${Array.from({ length: pages }, (_, i) => `${3 + 2 * i} 0 R`).join(' ')}]>>`)
  for (let i = 1; i <= pages; i++) {
    add(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${100 + i} 200]/Contents ${at.length + 2} 0 R>>`)
    add(`<</Length 50000>>\nstream\n${' '.repeat(50000)}\nendstream`)
  }
  if (damaged) at[2 * damaged] += 7
  const xref = s.length
  s += `xref\n0 ${at.length + 1}\n0000000000 65535 f \n${at.map((x) => `${String(x).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<</Size ${at.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(s)
}

test('a big PDF opens, and jumps to a page, without fetching the rest of it', async () => {
  const file = book(100)
  let asked = 0
  class Parts extends PDFDataRangeTransport {
    override requestDataRange(from: number, to: number) {
      asked += to - from
      setTimeout(() => this.onDataRange(from, file.slice(from, to)))
    }
  }
  const task = getDocument({ range: new Parts(file.length, null), disableAutoFetch: true, disableStream: true, verbosity: 0 })
  const pdf = await task.promise
  const wide = async (n: number) => (await pdf.getPage(n)).view[2]
  expect([pdf.numPages, await wide(1), await wide(70), await wide(2), await wide(100)]).toEqual([100, 101, 170, 102, 200])
  expect(asked / file.length).toBeLessThan(0.15)
  await task.destroy()
})

test('a damaged PDF that is all there is still repaired', async () => {
  const task = getDocument({ data: book(6, 3), verbosity: 0 })
  const pdf = await task.promise
  expect((await pdf.getPage(3)).view[2]).toBe(103)
  await task.destroy()
})
