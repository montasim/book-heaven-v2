import { GENRES, type Genre } from './types.ts'

/* cloth, lettering, cover art: three tones to a colour, so the shelves run like a dawn sky */
const CLOTH = [
  ['#5265ab', '#fff', '#a3b0ea'],
  ['#5b6db5', '#fff', '#b7c2f2'],
  ['#98a6dd', '#141b40', '#cdd5f6'],
  ['#3d52d5', '#fff', '#93a3f5'],
  ['#5068d8', '#fff', '#b4c0fa'],
  ['#8fa5ee', '#101a44', '#c9d4fb'],
  ['#a9c4f0', '#10264a', '#5f87cc'],
  ['#c3d7f5', '#12294d', '#7fa0d8'],
  ['#8cb0e0', '#0c2140', '#d0e0f6'],
  ['#b3a8e6', '#1f1748', '#dcd6f8'],
  ['#cfc6f0', '#261d52', '#9383d6'],
  ['#9686d4', '#160f3a', '#cfc6f3'],
  ['#e6b3c8', '#43142a', '#f7dde7'],
  ['#d98fae', '#3b0e22', '#f4cadb'],
  ['#f1d0dd', '#47172d', '#d98fae'],
  ['#ec8f78', '#351107', '#f9c8bb'],
  ['#f4b09e', '#3a1409', '#e17a60'],
  ['#e0745c', '#2a0a03', '#f6b9aa'],
  ['#f3cf9b', '#3a2606', '#e0a24f'],
  ['#f8e2bf', '#3d2a0a', '#e5b56c'],
  ['#ecb76c', '#332003', '#fae0b5'],
  ['#2c7a76', '#fff', '#8fd0c9'],
  ['#82c2b8', '#0b302b', '#cdeae4'],
  ['#a9d8cf', '#0d332d', '#5a9f95'],
  ['#557a4c', '#fff', '#b3cfa9'],
  ['#96ba90', '#14300f', '#d5e7d0'],
  ['#bcd5ac', '#1c3410', '#7ba06c'],
]

/** The colour of each subject. There are fewer colours than subjects, so shelves that are often neighbours differ. */
const COLOUR: Record<Genre, number> = {
  'Novels & Stories': 0, Thrillers: 1, Classics: 3,
  'Quran & Prayer': 7, 'Muslim Life': 2, 'Faith & Doubt': 7,
  Family: 4, 'Self-Help': 6, 'Career & Business': 5, 'Money & Economy': 8,
  'History & Lives': 3, Science: 4, Programming: 5, 'Arts & Hobbies': 6,
}
export const clothOf = (genre: Genre) => CLOTH[COLOUR[genre] * 3][0]

const ART = [
  'M50 62a34 34 0 1 0 .1 0zM50 78a18 18 0 1 1-.1 0z',
  'M0 150V112C22 84 38 92 54 104S86 118 100 88v62z',
  'M18 128V72a32 32 0 0 1 64 0v56h-14V74a18 18 0 0 0-36 0v54z',
  'M0 70h100v9H0zM0 88h100v9H0zM0 106h100v9H0zM0 124h100v3H0z',
  'M10 128L50 62l40 66zM50 88l-16 28h32z',
  'M12 66h22v22H12zM39 66h22v22H39zM66 66h22v22H66zM12 93h22v22H12zM66 93h22v22H66zM39 93h22v22H39z',
  'M100 60v72A36 36 0 0 1 100 60zM0 60a36 36 0 0 1 0 72z',
  'M50 58l9 24 26 1-20 16 7 25-22-14-22 14 7-25-20-16 26-1z',
]

/* art starts below the title and is cropped a different way per book */
const TOP = [62, 94, 40, 70, 62, 66, 60, 58]
const CROP = [[1, 0], [1.7, 0], [1.7, 70], [2.5, 75]]

export type Look = {
  /** cloth, lettering, art */
  c: string
  t: string
  a: string
  /** the drawing and where it sits */
  m: string
  tr: string
  /** size of the spine on the shelf */
  w: number
  h: number
  /** the real cover, shown over the drawing */
  img?: string | null
}

/** The drawn cover of a book. The same book always looks the same. */
export function dress(b: { id: number; genre: Genre; pages: number | null; skin?: number | null; cover?: string | null }): Look {
  const look = b.skin ?? b.id
  /* a tab that is older than a new name must not break */
  const g = Math.max(0, GENRES.indexOf(b.genre))
  const [c, t, a] = CLOTH[COLOUR[GENRES[g]] * 3 + ((look * 5 + (look >> 2)) % 3)]
  const k = look % 14
  const i = (k * 3 + g * 2) % 8
  const [s, x] = CROP[(g + (k >> 3) * 2 + (k & 1)) % 4]
  return {
    c, t, a,
    m: ART[i],
    tr: `translate(${-x} ${(64 - s * TOP[i]).toFixed(1)}) scale(${s})`,
    w: Math.round(25 + Math.min(b.pages || 250, 1200) / 27),
    h: 156 + ((look * look * 7 + look * 19) % 47),
    img: b.cover,
  }
}

export const FACES = ['#f2a48c', '#9cd3c4', '#f0cf7a', '#a9c4f2', '#dcb3e0', '#c5d89a']
export const OWNER_FACE = '#cfd8fb'
export const NEW_FACE = '#c5d89a'
export const initials = (name: string) => name.trim().split(/\s+/).map((w) => [...w][0] ?? '').slice(0, 2).join('').toUpperCase()
export const first = (name: string) => name.trim().split(/\s+/)[0]
