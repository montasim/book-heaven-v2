/* Runs after npm install. To open a PDF, PDF.js reads something of every page when all pages stand in one list. In many big
   files that is spread over the whole file, so all of it was fetched before the first page showed. In such a list the place
   of a page is its number, so one look is enough. A file that is all there is still read the old way, which also finds damage.
   shortcut: an empty group and a group of several pages in the same list can hide each other, then a big file shows a wrong page; read the groups first if that is ever seen.
   tests/pdf.test.ts checks it. */
import { readFileSync, writeFileSync } from 'node:fs'

const file = new URL('../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs', import.meta.url)
const at = 'for(let e=h.length-1;e>=0;e--){const n=h[e];t.push(n);a===this.toplevelPagesDict&&'
const look =
  '/*pdf-pages*/if(!r.stream.isDataLoaded&&a===this.toplevelPagesDict&&h.length===c&&h[e]instanceof Ref&&!h.some(n=>n instanceof Ref&&s.has(n)&&s.get(n)!==1)){const n=h[e],p=await r.fetchAsync(n);if(p instanceof Dict&&isName(p.getRaw("Type"),"Page")){s.has(n)||s.put(n,1);i.has(n)||i.put(n,e);return[p,n]}}/*end*/'

const now = readFileSync(file, 'utf8')
const code = now.replace(/\/\*pdf-pages\*\/.*?\/\*end\*\//, '')
if (code.split(at).length !== 2) throw new Error('PDF.js has changed: look at getPageDict in pdf.worker.mjs again and update scripts/pdf-pages.mjs')
const next = code.replace(at, () => look + at)
if (next !== now) writeFileSync(file, next)
