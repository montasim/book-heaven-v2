/* Fills an empty database with the sample library from the design. Never touches one that has books. */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { strToU8, zipSync } from 'fflate'
import { db } from '../src/db/index.ts'
import * as s from '../src/db/schema.ts'
import { FACES } from '../src/lib/art.ts'
import { day as dn, iso } from '../src/lib/dates.ts'
import type { FileKind, Genre, Mark, RequestKind, ShopKind } from '../src/lib/types.ts'
import { env } from '../src/server/env.ts'
import { today } from '../src/server/library.ts'

const RAW: Partial<Record<Genre, string>> = {
'Novels & Stories': 'The Kite Runner|Khaled Hosseini|371|12;Norwegian Wood|Haruki Murakami|296|13;Life of Pi|Yann Martel|319|9;Never Let Me Go|Kazuo Ishiguro|288|11;The Book Thief|Markus Zusak|552|14;Dune|Frank Herbert|688|18;Americanah|Chimamanda Ngozi Adichie|477|15;The Alchemist|Paulo Coelho|208|8;Kafka on the Shore|Haruki Murakami|505|16;Pachinko|Min Jin Lee|490|15;The Namesake|Jhumpa Lahiri|291|11;Circe|Madeline Miller|400|14;The Road|Cormac McCarthy|287|10;Homegoing|Yaa Gyasi|320|12',
Classics: '1984|George Orwell|328|7;Pride and Prejudice|Jane Austen|432|8;Crime and Punishment|Fyodor Dostoevsky|671|14;The Great Gatsby|F. Scott Fitzgerald|180|6;Jane Eyre|Charlotte Brontë|532|9;The Stranger|Albert Camus|123|8;Moby-Dick|Herman Melville|720|13;Frankenstein|Mary Shelley|280|7;The Trial|Franz Kafka|255|9;Dracula|Bram Stoker|418|8;Middlemarch|George Eliot|880|16;Gitanjali|Rabindranath Tagore|128|6;Things Fall Apart|Chinua Achebe|209|9;Don Quixote|Miguel de Cervantes|992|19',
'Self-Help': 'Thinking, Fast and Slow|Daniel Kahneman|499|17;Meditations|Marcus Aurelius|254|9;Man’s Search for Meaning|Viktor Frankl|165|10;Quiet|Susan Cain|333|13;Atomic Habits|James Clear|320|16;Flow|Mihaly Csikszentmihalyi|303|14;Deep Work|Cal Newport|296|15;Mindset|Carol Dweck|276|12;Influence|Robert Cialdini|336|18;The Courage to Be Disliked|Ichiro Kishimi|288|14;Grit|Angela Duckworth|352|13;Stolen Focus|Johann Hari|352|16;Four Thousand Weeks|Oliver Burkeman|288|17;Predictably Irrational|Dan Ariely|349|12',
'History & Lives': 'Sapiens|Yuval Noah Harari|443|19;Guns, Germs, and Steel|Jared Diamond|480|17;The Silk Roads|Peter Frankopan|636|21;SPQR|Mary Beard|608|20;The Wright Brothers|David McCullough|336|14;Educated|Tara Westover|352|13;Long Walk to Freedom|Nelson Mandela|656|18;Persepolis|Marjane Satrapi|341|16;Night|Elie Wiesel|120|8;The Argumentative Indian|Amartya Sen|432|15;Born a Crime|Trevor Noah|304|13;Becoming|Michelle Obama|448|18;Prisoners of Geography|Tim Marshall|320|12;The Diary of a Young Girl|Anne Frank|283|7',
Science: 'Cosmos|Carl Sagan|396|16;A Brief History of Time|Stephen Hawking|212|13;The Selfish Gene|Richard Dawkins|360|15;The Gene|Siddhartha Mukherjee|592|19;Silent Spring|Rachel Carson|400|14;Why We Sleep|Matthew Walker|368|15;Entangled Life|Merlin Sheldrake|352|18;The Body|Bill Bryson|464|17;Chaos|James Gleick|384|16;Surely You’re Joking|Richard Feynman|352|14;Astrophysics for People in a Hurry|Neil deGrasse Tyson|222|12;The Hidden Life of Trees|Peter Wohlleben|288|15;The Code Book|Simon Singh|432|15;Lab Girl|Hope Jahren|304|13',
'Career & Business': 'Zero to One|Peter Thiel|224|16;Shoe Dog|Phil Knight|400|15;The Lean Startup|Eric Ries|336|17;Good to Great|Jim Collins|320|18;The Psychology of Money|Morgan Housel|256|14;Rework|Jason Fried|288|13;The Mom Test|Rob Fitzpatrick|138|15;Radical Candor|Kim Scott|336|17;High Output Management|Andrew Grove|272|16;Measure What Matters|John Doerr|320|18;Start with Why|Simon Sinek|256|12;Never Split the Difference|Chris Voss|288|16;Creativity, Inc.|Ed Catmull|368|19;Range|David Epstein|368|14',
'Arts & Hobbies': 'The Design of Everyday Things|Don Norman|368|19;Don’t Make Me Think|Steve Krug|216|28;The Pragmatic Programmer|David Thomas|352|34;Clean Code|Robert Martin|464|32;Refactoring UI|Adam Wathan|252|29;Thinking with Type|Ellen Lupton|224|21;The Elements of Style|William Strunk|105|8;On Writing|Stephen King|320|12;Steal Like an Artist|Austin Kleon|160|11;Bird by Bird|Anne Lamott|256|12;Salt, Fat, Acid, Heat|Samin Nosrat|480|27;Ways of Seeing|John Berger|176|11;The Elements of Typographic Style|Robert Bringhurst|398|26;Universal Principles of Design|William Lidwell|272|25'
}
const BOUGHT = ['01-09', '01-24', '02-13', '03-07', '03-28', '04-11', '04-18', '05-02', '05-16', '05-30', '06-12', '06-27', '07-11', '08-08', '08-22', '09-05', '09-19', '10-03', '10-03', '10-03', '10-04', '10-04', '10-10', '10-17', '10-24', '10-31', '11-07', '11-14', '11-28', '12-03', '12-12', '12-16', '12-20', '12-23']
const LENT = ['Norwegian Wood', 'Thinking, Fast and Slow', 'SPQR', 'Shoe Dog', 'Dune', 'Quiet', 'Cosmos', '1984', 'Circe', 'Sapiens', 'Educated', 'Deep Work', 'Pachinko']
const SHOPS: Record<ShopKind, string[]> = { online: ['PageCart', 'Bookwise'], page: ['Second Page Books', 'The Reading Room'], store: ['Harbour Books', 'Old Town Bookshop'] }
/* the openings of books whose copyright has ended */
const TEXT: Record<string, string[][]> = {
'Pride and Prejudice': [['It is a truth universally acknowledged, that a single man in possession of a good fortune, must be in want of a wife.', 'However little known the feelings or views of such a man may be on his first entering a neighbourhood, this truth is so well fixed in the minds of the surrounding families, that he is considered as the rightful property of some one or other of their daughters.'], ['“My dear Mr. Bennet,” said his lady to him one day, “have you heard that Netherfield Park is let at last?”', 'Mr. Bennet replied that he had not.', '“But it is,” returned she; “for Mrs. Long has just been here, and she told me all about it.”', 'Mr. Bennet made no answer.', '“Do not you want to know who has taken it?” cried his wife impatiently.', '“You want to tell me, and I have no objection to hearing it.”', 'This was invitation enough.'], ['“Why, my dear, you must know, Mrs. Long says that Netherfield is taken by a young man of large fortune from the north of England; that he came down on Monday in a chaise and four to see the place, and was so much delighted with it that he agreed with Mr. Morris immediately; that he is to take possession before Michaelmas, and some of his servants are to be in the house by the end of next week.”', '“What is his name?”', '“Bingley.”', '“Is he married or single?”'], ['“Oh! single, my dear, to be sure! A single man of large fortune; four or five thousand a year. What a fine thing for our girls!”', '“How so? how can it affect them?”', '“My dear Mr. Bennet,” replied his wife, “how can you be so tiresome! You must know that I am thinking of his marrying one of them.”', '“Is that his design in settling here?”']],
Frankenstein: [['You will rejoice to hear that no disaster has accompanied the commencement of an enterprise which you have regarded with such evil forebodings. I arrived here yesterday, and my first task is to assure my dear sister of my welfare and increasing confidence in the success of my undertaking.'], ['I am already far north of London, and as I walk in the streets of Petersburgh, I feel a cold northern breeze play upon my cheeks, which braces my nerves and fills me with delight. Do you understand this feeling?']],
'Moby-Dick': [['Call me Ishmael. Some years ago—never mind how long precisely—having little or no money in my purse, and nothing particular to interest me on shore, I thought I would sail about a little and see the watery part of the world.'], ['It is a way I have of driving off the spleen and regulating the circulation.']]
}

type Seed = { title: string; author: string; genre: Genre; pages: number; price: number | null; date: number; kind: ShopKind; shop: string; mark: Mark; paper?: boolean }

if ((await db.select({ id: s.book.id }).from(s.book).limit(1)).length) {
  console.error('This database has books already. Nothing was changed.')
  process.exit(1)
}
if (env.R2_BUCKET) {
  console.error('The sample files are only for a machine without R2. Leave the R2_ settings empty first.')
  process.exit(1)
}

/* the sample was drawn for 25 December 2026; move every date along so it always looks like today */
const DRAWN = dn('2026-12-25')
const shift = today() - DRAWN
const on = (d: string | number) => iso((typeof d === 'number' ? d : dn(d)) + shift)

const list: Seed[] = []
for (const genre of Object.keys(RAW) as Genre[]) {
  for (const r of RAW[genre]!.split(';')) {
    const [title, author, pages, price] = r.split('|')
    list.push({ title, author, genre, pages: +pages, price: +price * 100, date: 0, kind: 'online', shop: '', mark: 'read' })
  }
}
const n = list.length
const old = n - BOUGHT.length
const [a, z] = [dn('2021-02-10'), dn('2025-12-20')]
const ks = list.map((_, i) => (i * 37 + 11) % n)
/* a book is always bought before it is lent */
list.forEach((b, id) => {
  if (!LENT.includes(b.title) || ks[id] < old) return
  const j = list.findIndex((o, i) => i > id % 40 && !LENT.includes(o.title) && ks[i] < old - 6)
  ;[ks[id], ks[j]] = [ks[j], ks[id]]
})
list.forEach((b, id) => {
  const k = ks[id]
  b.date = k < old ? Math.round(a + (z - a) * (k / (old - 1)) ** 0.85) : dn(`2026-${BOUGHT[k - old]}`)
  b.kind = (['online', 'online', 'page', 'store', 'online', 'page', 'store'] as const)[k % 7]
  b.shop = SHOPS[b.kind][(k >> 1) % 2]
  b.mark = b.title === 'Sapiens' ? 'read' : k > n - 4 ? 'unread' : k % 23 === 5 ? 'reading' : k % 3 === 1 ? 'unread' : 'read'
})
/* two titles that exist only as files */
list.push(
  { title: 'The Time Machine', author: 'H. G. Wells', genre: 'Novels & Stories', pages: 118, price: null, date: dn('2024-03-02'), kind: 'online', shop: 'Own file', mark: 'read', paper: false },
  { title: 'Walden', author: 'Henry David Thoreau', genre: 'Self-Help', pages: 352, price: null, date: dn('2024-06-15'), kind: 'online', shop: 'Own file', mark: 'read', paper: false },
)

const books = await db.insert(s.book).values(list.map((b, i) => ({
  title: b.title, author: b.author, genre: b.genre, pages: b.pages, price: b.price, boughtOn: on(b.date), shopKind: b.kind, shop: b.shop, mark: b.mark, paper: b.paper ?? true, skin: i,
}))).returning()
const book = (t: string) => books.find((b) => b.title === t)!

const PEOPLE = ['Maya Chen', 'Tariq Islam', 'Elena Rossi', 'Sam Okafor', 'Priya Nair']
const people = await db.insert(s.person).values(PEOPLE.map((name, i) => ({
  name, email: `${name.split(' ')[0].toLowerCase()}@example.com`, color: FACES[i], joinedAt: name === 'Priya Nair' ? null : new Date().toISOString(), paper: i < 3,
}))).returning()

const LOANS: [string, number, string, string, string?][] = [
  ['Norwegian Wood', 0, '2026-12-01', '2026-12-22'], ['Thinking, Fast and Slow', 1, '2026-12-06', '2026-12-27'], ['SPQR', 2, '2026-12-13', '2027-01-03'], ['Shoe Dog', 3, '2026-12-19', '2027-01-09'], ['Dune', 4, '2026-12-22', '2027-01-12'],
  ['Dune', 0, '2026-03-02', '2026-03-23', '2026-03-29'], ['Quiet', 0, '2026-06-05', '2026-06-26', '2026-06-25'], ['Cosmos', 1, '2026-04-10', '2026-05-01', '2026-04-27'], ['1984', 1, '2026-08-01', '2026-08-15', '2026-08-14'], ['Circe', 1, '2026-10-02', '2026-10-23', '2026-10-20'], ['Sapiens', 2, '2026-07-04', '2026-07-25', '2026-07-24'], ['Educated', 2, '2026-09-12', '2026-10-03', '2026-10-01'], ['Deep Work', 3, '2026-05-20', '2026-06-10', '2026-06-18'], ['Pachinko', 4, '2026-09-01', '2026-09-22', '2026-09-20'],
]
await db.insert(s.loan).values(LOANS.map(([t, p, out, due, back]) => ({ bookId: book(t).id, personId: people[p].id, outOn: on(out), dueOn: on(due), backOn: back ? on(back) : null })))

/* title, ebook, audiobook, minutes: true is for everyone, a list is for those people only */
const FILES: [string, true | number[] | null, (true | number[] | null)?, number?][] = [
  ['Cosmos', [2]], ['Educated', null, [0, 4], 730], ['Dune', null, [], 1262], ['Sapiens', [], [2], 918], ['Atomic Habits', [1], [1, 3], 335], ['Deep Work', [0]], ['Walden', true, true, 742], ['The Time Machine', true, true, 221], ['Meditations', true, true, 324],
  ['Gitanjali', true], ['Middlemarch', true], ['Dracula', true, true, 958], ['Moby-Dick', true], ['Jane Eyre', true], ['Frankenstein', true, true, 512], ['Pride and Prejudice', true, true, 695],
]

/** A small but real EPUB: the opening where we have it, then empty sample pages. */
function epub(title: string, author: string) {
  const x = (v: string) => v.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`)
  const pages = TEXT[title] ?? [['This is a sample book. Upload your own file to read the real one.']]
  const chapters = [pages.flat(), ...Array.from({ length: 5 }, (_, i) => Array.from({ length: 14 }, () => `Sample page. Chapter ${i + 2} of ${title} would be here. `.repeat(6)))]
  const doc = (i: number) => `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>${x(title)}</title></head><body><h2>Chapter ${i + 1}</h2>${chapters[i].map((p) => `<p>${x(p)}</p>`).join('')}</body></html>`
  return zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'),
    'book.opf': strToU8(`<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">sample</dc:identifier><dc:title>${x(title)}</dc:title><dc:creator>${x(author)}</dc:creator><dc:language>en</dc:language></metadata><manifest>${chapters.map((_, i) => `<item id="c${i}" href="c${i}.xhtml" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine>${chapters.map((_, i) => `<itemref idref="c${i}"/>`).join('')}</spine></package>`),
    ...Object.fromEntries(chapters.map((_, i) => [`c${i}.xhtml`, strToU8(doc(i))])),
  })
}
/** Silence: MPEG 2.5 layer III, 8 kbit/s, 8 kHz, mono. One frame is 72 bytes and lasts 72 ms. */
function silence(seconds: number) {
  const frames = Math.round(seconds / 0.072)
  const b = new Uint8Array(frames * 72)
  for (let i = 0; i < frames; i++) b.set([0xff, 0xe3, 0x18, 0xc4], i * 72)
  return b
}

const dir = join(env.DATA_DIR, 'files')
await Promise.all(['ebook', 'audio'].map((k) => mkdir(join(dir, k), { recursive: true })))
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-')
for (const [title, ebook, audio, minutes] of FILES) {
  const b = book(title)
  for (const [kind, who] of [['ebook', ebook], ['audio', audio]] as [FileKind, true | number[] | null | undefined][]) {
    if (!who) continue
    const ext = kind === 'ebook' ? 'epub' : 'mp3'
    const key = `${kind}/sample-${slug(title)}.${ext}`
    /* one second of silence for every minute of the real book, so the sample stays small */
    const seconds = kind === 'audio' ? minutes! : null
    const bytes = kind === 'ebook' ? epub(b.title, b.author) : silence(seconds!)
    await writeFile(join(dir, key), bytes)
    const [f] = await db.insert(s.file).values({
      bookId: b.id, kind, key, name: `${slug(title)}.${ext}`, mime: kind === 'ebook' ? 'application/epub+zip' : 'audio/mpeg', size: bytes.length, seconds, open: who === true, rightsOk: true,
      chapters: seconds ? Array.from({ length: Math.ceil(seconds / 90) }, (_, i) => ({ title: `Chapter ${i + 1}`, at: i * 90 })) : [],
    }).returning()
    if (who !== true && who.length) await db.insert(s.access).values(who.map((p) => ({ fileId: f.id, personId: people[p].id })))
  }
}

const ask = (kind: RequestKind, who: number, title: string, more: { until?: string; note?: string } = {}) => ({ kind, personId: people[who].id, bookId: book(title).id, ...more })
await db.insert(s.request).values([
  ask('late', 3, 'Shoe Dog', { until: on('2027-01-16'), note: 'Travelling until the 14th' }), ask('book', 2, 'Circe'), ask('book', 0, 'Homegoing'),
  { kind: 'join', name: 'Noor Ali', email: 'noor@example.com' }, ask('wait', 0, 'SPQR'), ask('audio', 2, 'Dune'), ask('ebook', 3, 'Sapiens'),
])
await db.insert(s.setting).values({ id: 1 }).onConflictDoNothing()
console.log(`${books.length} sample books, ${people.length} people. Sign in with ${env.OWNER_EMAIL} to be the owner.`)
process.exit(0)
