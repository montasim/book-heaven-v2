/* Finding a Bangla name that someone types in English letters: "himu", "poddoja", "moyurakkhi". */

const BANGLA: Record<string, string> = {
  ক: 'k', খ: 'k', গ: 'g', ঘ: 'g', ঙ: 'n', চ: 'c', ছ: 'c', জ: 'j', ঝ: 'j', ঞ: 'n', ট: 't', ঠ: 't', ড: 'd', ঢ: 'd', ণ: 'n', ত: 't', থ: 't', দ: 'd', ধ: 'd', ন: 'n', প: 'p', ফ: 'f', ব: 'b', ভ: 'b', ম: 'm', য: 'j', র: 'r', ল: 'l', শ: 's', ষ: 's', স: 's', হ: 'h', ৎ: 't', 'ং': 'n',
  ই: 'i', ঈ: 'i', 'ি': 'i', 'ী': 'i', ঐ: 'i', 'ৈ': 'i', উ: 'u', ঊ: 'u', 'ু': 'u', 'ূ': 'u', ঔ: 'u', 'ৌ': 'u', ঋ: 'ri', 'ৃ': 'ri',
}
/** Two spellings of one sound become the same; `a`, `e` and `o` are written too differently to count. */
const same = (s: string) => s.replace(/([dts])m/g, '$1').replace(/(.)\1+/g, '$1')

const read = (word: string) => same([...word].map((c) => BANGLA[c] ?? (/[০-৯]/.test(c) ? String(c.charCodeAt(0) - 0x9e6) : '')).join(''))
/** চাঁদ is written "chad" and "chand", স্বপ্ন "shopno" and "swapno": both ways count. */
const fromBangla = (word: string) => {
  const w = word.normalize('NFC').replace(/ক্ষ/g, 'ক').replace(/জ্ঞ/g, 'গ').replace(/ঙ্গ/g, 'ঙ').replace(/্য/g, '').replace(/য\u09bc/g, 'ই').replace(/[ডঢ]\u09bc/g, 'র')
  return [w, w.replace(/ঁ/g, 'ন')].flatMap((x) => [x, x.replace(/্ব/g, '')]).map(read)
}
const fromEnglish = (word: string) =>
  same(
    word
      .replace(/^series$/, 'sirij').replace(/ksh|kkh/g, 'k').replace(/ph/g, 'f').replace(/([bcdgjkt])h+/g, '$1').replace(/sh/g, 's').replace(/ng/g, 'n')
      /* the y of "satyajit" is only a way of saying the letter before it */
      .replace(/([b-df-hj-np-tv-z])y(?=[aeiou])/g, '$1')
      .replace(/ee|y/g, 'i').replace(/oo/g, 'u').replace(/[vw]/g, 'b').replace(/z/g, 'j').replace(/q|c(?=[ktrl])/g, 'k').replace(/[aeo]/g, ''),
  )

const known = new Map<string, string[][]>()
const soundsOf = (text: string) => {
  let all = known.get(text)
  if (!all) known.set(text, (all = (text.match(/[\u0980-\u09ff]+/g) ?? []).map(fromBangla)))
  return all
}
let last = { asked: '', keys: [] as string[] }
/** The sounds of what someone typed; none when it is not in English letters. A page of counts asks for the same words again and again. */
export function soundsIn(asked: string) {
  if (last.asked !== asked) last = { asked, keys: /[^\x20-\x7e]/.test(asked) ? [] : asked.toLowerCase().split(/[^a-z0-9]+/).map(fromEnglish).filter(Boolean) }
  return last.keys
}
/** Whether every English word asked for begins a Bangla word of `text`, by sound. One sound alone would fit half the library. */
export function soundsLike(text: string, asked: string) {
  const keys = soundsIn(asked)
  const whole = keys.join('')
  if (whole.length < 2) return false
  const all = soundsOf(text)
  const has = (k: string) => all.some((ways) => ways.some((w) => w.startsWith(k)))
  /* শরৎচন্দ্র is one word, "sarat chandra" two */
  return keys.every(has) || has(whole)
}
