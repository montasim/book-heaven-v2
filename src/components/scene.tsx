import type { ReactNode } from 'react'

/* Small drawings for screens with nothing on them. All are made of what the site is made of: cloth books, a shelf, threads and dashed gaps. */

const C = { navy: '#5262a8', blue: '#3d52d5', peri: '#8fa5ee', sky: '#a9c4f0', lilac: '#b3a8e6', rose: '#e6b3c8', coral: '#ec8f78', peach: '#f4b09e', sand: '#f3cf9b' }
/** The top of the shelf. */
const Y = 192
const SOFT = 'fill-none stroke-edge stroke-2 [stroke-linecap:round] [stroke-linejoin:round]'
const GAP = `${SOFT} [stroke-dasharray:6_6] animate-[march_1.6s_linear_infinite]`
/* things turn around a place of their own */
const own = '[transform-box:fill-box]'
const FLOAT = `${own} animate-[float_5s_ease-in-out_infinite]`

/** A book standing with its left foot at x; `r` leans it over. `t` is written on its back. */
function Book({ x, w = 24, h, c, r = 0, y = Y, t }: { x: number; w?: number; h: number; c: string; r?: number; y?: number; t?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${r} ${r > 0 ? w : 0} 0)`}>
      <path d={`M0 0V${4 - h}q0-4 4-4H${w - 4}q4 0 4 4V0z`} fill={c} />
      <path d={`M0 0V${4 - h}q0-4 4-4H${w - 4}q4 0 4 4V0z`} fill="url(#scene-light)" />
      <path d={`M0 ${16 - h}H${w}M0 ${21 - h}H${w}M0 -12H${w}`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" />
      {t && (
        <text x={w / 2} y={-h / 2 + 17} textAnchor="middle" fill="#fff" fontSize="46" fontWeight="300" letterSpacing="-2">
          {t}
        </text>
      )}
    </g>
  )
}
/** A book lying on its side, its back to the front. */
const Lying = ({ x, y, w, h = 20, c }: { x: number; y: number; w: number; h?: number; c: string }) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx="4" fill={c} />
    <path d={`M${x + 14} ${y}v${h}M${x + 19} ${y}v${h}M${x + w - 14} ${y}v${h}`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.6" />
  </g>
)
const Board = ({ x = 40, w = 280 }: { x?: number; w?: number }) => (
  <g>
    <ellipse cx={x + w / 2} cy={Y + 32} rx={w / 2.3} ry="7" fill="rgb(var(--sh))" opacity=".13" />
    <rect x={x} y={Y} width={w} height="12" rx="5" className="fill-card stroke-line" />
  </g>
)
const Gap = ({ x, w = 24, h }: { x: number; w?: number; h: number }) => <path d={`M${x} ${Y - 1}V${Y - h + 4}q0-4 4-4h${w - 8}q4 0 4 4V${Y - 1}`} className={GAP} />
const Star = ({ x, y, r = 3, late }: { x: number; y: number; r?: number; late?: boolean }) => (
  <path d={`M${x} ${y - r * 2}q${r * 0.3} ${r * 1.7} ${r * 2} ${r * 2}q${r * -1.7} ${r * 0.3} ${r * -2} ${r * 2}q${r * -0.3} ${r * -1.7} ${r * -2} ${r * -2}q${r * 1.7} ${r * -0.3} ${r * 2} ${r * -2}z`} fill={C.sand} className={`animate-[twinkle_3s_ease-in-out_infinite] ${late ? '[animation-delay:-1.4s]' : ''}`} />
)
/** A magnifying glass; x and y are the middle of the glass. */
const Lens = ({ x, y, r = 30 }: { x: number; y: number; r?: number }) => (
  <g>
    <path d={`M${x + r * 0.74} ${y + r * 0.74}l${r * 0.75} ${r * 0.75}`} stroke={C.navy} strokeWidth="11" strokeLinecap="round" />
    <circle cx={x} cy={y} r={r} className="fill-tint" fillOpacity=".72" stroke={C.blue} strokeWidth="6" />
    <path d={`M${x - r * 0.55} ${y - r * 0.2}a${r * 0.6} ${r * 0.6} 0 0 1 ${r * 0.45} ${r * -0.4}`} stroke="#fff" strokeOpacity=".9" strokeWidth="3.5" strokeLinecap="round" fill="none" />
  </g>
)
/** An open book seen from the front. */
const Open = ({ children }: { children?: ReactNode }) => (
  <g>
    <ellipse cx="180" cy="214" rx="112" ry="8" fill="rgb(var(--sh))" opacity=".15" />
    <path d="M62 86q0-8 8-8h100q10 0 10 8 0-8 10-8h100q8 0 8 8v108q0 8-8 8H70q-8 0-8-8z" fill={C.blue} />
    <path d="M72 76q58-14 108 8v112q-50-20-108-8zM288 76q-58-14-108 8v112q50-20 108-8z" className="fill-card stroke-line" />
    <path d="M180 84v112" className="stroke-bar" strokeWidth="2" />
    {children}
  </g>
)

const scenes = {
  /** 404: two books and the glass that looks for the one between them */
  lost: (
    <>
      <Board />
      <Book x={58} w={20} h={84} c={C.lilac} />
      <Book x={82} w={56} h={122} c={C.blue} t="4" />
      <Gap x={148} w={64} h={122} />
      <Book x={222} w={56} h={122} c={C.coral} t="4" />
      <Book x={281} w={18} h={92} c={C.sand} r={-9} />
      <g className="animate-[seek_7s_ease-in-out_infinite]">
        <Lens x={180} y={126} r={29} />
      </g>
      <Star x={52} y={62} />
      <Star x={300} y={48} r={4} late />
    </>
  ),
  /** 500: one of the two threads of the shelf is torn */
  broken: (
    <>
      <ellipse cx="190" cy="228" rx="104" ry="6" fill="rgb(var(--sh))" opacity=".11" />
      <g className="origin-[84px_0px] animate-[sway_4.5s_ease-in-out_infinite_alternate]">
        <path d="M84 0V120" className={SOFT} />
        <g transform="rotate(13 84 120) translate(0 -72)">
          <rect x="62" y={Y} width="236" height="12" rx="5" className="fill-card stroke-line" />
          <circle cx="84" cy={Y + 6} r="3" className="fill-edge" />
          <circle cx="276" cy={Y + 6} r="3" className="fill-edge" />
          <Book x={100} w={48} h={96} c={C.blue} t="5" />
          <Book x={154} w={48} h={96} c={C.lilac} t="0" r={5} />
          <Book x={218} w={48} h={96} c={C.coral} t="0" r={12} />
        </g>
      </g>
      <g className="origin-[288px_0px] animate-[sway_3.2s_ease-in-out_infinite_alternate]">
        <path d="M288 0v44q0 9 7 11t6 9" className={SOFT} />
      </g>
      <Star x={52} y={150} late />
    </>
  ),
  /** no connection: the plug does not reach */
  offline: (
    <>
      <Board />
      <Book x={56} w={24} h={92} c={C.lilac} />
      <Book x={82} w={36} h={116} c={C.blue} />
      <Book x={242} w={36} h={116} c={C.coral} />
      <Book x={280} w={24} h={86} c={C.sand} />
      <g className="animate-[reach_3s_ease-in-out_infinite]">
        <path d="M100 76V58q0-24 24-24t24 24v20q0 18 8 18" className={`${SOFT} stroke-[3]!`} />
        <path d="M152 86h12q9 0 9 10t-9 10h-12z" fill={C.blue} />
        <path d="M173 91h9M173 101h9" stroke={C.navy} strokeWidth="3" strokeLinecap="round" />
      </g>
      <path d="M260 76V60q0-22-20-22t-20 22v18q0 18-6 18" className={`${SOFT} stroke-[3]!`} />
      <path d="M216 84h-8q-10 0-10 12t10 12h8z" fill={C.coral} />
      <path d="M190 70l-3-9M200 68l4-8M190 122l-3 9M200 124l4 8" stroke={C.sand} strokeWidth="3.5" strokeLinecap="round" className="animate-[twinkle_1.5s_ease-in-out_infinite]" />
    </>
  ),
  /** nothing found */
  search: (
    <>
      <Board />
      <Book x={62} w={26} h={96} c={C.navy} />
      <Book x={90} w={20} h={112} c={C.peri} />
      <Book x={112} w={30} h={86} c={C.rose} />
      <Gap x={150} w={30} h={108} />
      <Book x={188} w={22} h={100} c={C.sand} />
      <Book x={212} w={32} h={116} c={C.blue} />
      <Book x={246} w={20} h={88} c={C.lilac} />
      <Book x={270} w={22} h={98} c={C.coral} r={-8} />
      <g className="animate-[scan_8s_ease-in-out_infinite]">
        <Lens x={165} y={112} r={27} />
      </g>
    </>
  ),
  /** the very first book */
  first: (
    <>
      <Board />
      <Gap x={84} w={28} h={96} />
      <Gap x={120} w={24} h={112} />
      <Gap x={204} w={30} h={104} />
      <Gap x={242} w={26} h={90} />
      <g className="animate-[land_4.5s_var(--ease-out)_infinite]">
        <Book x={156} w={36} h={118} c={C.blue} />
      </g>
      <Star x={130} y={48} />
      <Star x={226} y={56} r={4} late />
    </>
  ),
  /** every book is home */
  home: (
    <>
      <Board />
      <path d={`M82 ${Y}V112H278V${Y}z`} className="fill-tint" />
      <path d="M232 80V42h20v56z" fill={C.navy} />
      <path d="M242 32q-7-7 0-13t0-13" className={`${SOFT} animate-[steam_3.6s_ease-in-out_infinite]`} />
      <path d="M64 116L173 44q7-5 14 0l109 72q6 6-3 6H67q-9 0-3-6z" fill={C.blue} />
      <path d="M64 116L173 44q7-5 14 0l109 72q6 6-3 6H67q-9 0-3-6z" fill="url(#scene-light)" />
      <circle cx="180" cy="88" r="13" fill={C.sand} className="animate-[glowing_4s_ease-in-out_infinite]" />
      <path d="M180 75v26M167 88h26" stroke={C.blue} strokeWidth="2.5" />
      <Book x={98} w={22} h={58} c={C.lilac} />
      <Book x={122} w={28} h={50} c={C.coral} />
      <Book x={152} w={18} h={60} c={C.sky} />
      <Book x={172} w={26} h={54} c={C.sand} />
      <Book x={200} w={20} h={62} c={C.navy} />
      <Book x={222} w={24} h={48} c={C.rose} />
      <Book x={248} w={16} h={57} c={C.peri} />
    </>
  ),
  /** nobody asks for anything: time for tea */
  calm: (
    <>
      <Board x={70} w={220} />
      <Lying x={98} y={Y - 22} w={156} h={22} c={C.blue} />
      <Lying x={110} y={Y - 42} w={136} c={C.lilac} />
      <Lying x={102} y={Y - 64} w={142} h={22} c={C.coral} />
      <path d="M206 98h9q10 0 10 10t-13 11" fill="none" stroke={C.sand} strokeWidth="6" />
      <path d="M146 92h62v14q0 22-21 22h-20q-21 0-21-22z" fill={C.sand} />
      <path d="M146 92h62v14q0 22-21 22h-20q-21 0-21-22z" fill="url(#scene-light)" />
      {['M162 80q-6-9 0-17t0-17', 'M177 78q-6-10 0-20t0-20', 'M192 80q-6-9 0-17t0-17'].map((d, i) => (
        <path key={d} d={d} className={`${SOFT} stroke-[3]! animate-[steam_3.6s_ease-in-out_infinite]`} style={{ animationDelay: `${i * -1.2}s` }} />
      ))}
    </>
  ),
  /** no ebooks or audiobooks yet */
  media: (
    <>
      <Board x={70} w={220} />
      <g className={FLOAT}>
        <rect x="126" y="44" width="108" height="140" rx="14" fill={C.navy} />
        <rect x="134" y="52" width="92" height="124" rx="8" className="fill-card" />
        <path d="M148 134h64M148 146h64M148 158h38" className="stroke-bar" strokeWidth="5" strokeLinecap="round" />
        {[18, 34, 26, 40, 22, 30, 14].map((h, i) => (
          <rect key={i} x={149 + i * 9.5} y={92 - h / 2} width="5" height={h} rx="2.5" fill={i % 2 ? C.coral : C.blue} className={`${own} origin-center animate-[sound_1.4s_ease-in-out_infinite_alternate]`} style={{ animationDelay: `${i * -0.37}s` }} />
        ))}
        <path d="M112 104v-8a68 68 0 0 1 136 0v8" fill="none" stroke={C.lilac} strokeWidth="8" strokeLinecap="round" />
        <rect x="100" y="92" width="22" height="44" rx="10" fill={C.blue} />
        <rect x="238" y="92" width="22" height="44" rx="10" fill={C.blue} />
      </g>
    </>
  ),
  /** nothing borrowed: a bag that is ready */
  bag: (
    <>
      <ellipse cx="180" cy="222" rx="82" ry="7" fill="rgb(var(--sh))" opacity=".14" />
      <path d="M150 116V86q0-30 30-30t30 30v30" fill="none" stroke={C.navy} strokeWidth="7" strokeLinecap="round" />
      <g className="animate-[dip_5s_ease-in-out_infinite]">
        <Book x={136} w={30} h={92} c={C.coral} y={170} r={-5} />
        <Book x={176} w={34} h={104} c={C.blue} y={172} r={4} />
      </g>
      <path d="M112 112h136l10 98q1 10-9 10H111q-10 0-9-10z" fill={C.sand} />
      <path d="M112 112h136l10 98q1 10-9 10H111q-10 0-9-10z" fill="url(#scene-light)" />
      <path d="M150 114v16q0 28 30 28t30-28v-16" fill="none" stroke={C.navy} strokeWidth="7" strokeLinecap="round" />
      <path d="M180 198c-13-9-17-15-17-21a8.5 8.5 0 0 1 17-3 8.5 8.5 0 0 1 17 3c0 6-4 12-17 21z" fill={C.coral} />
    </>
  ),
  /** an address that no longer works */
  letter: (
    <>
      <ellipse cx="180" cy="222" rx="96" ry="7" fill="rgb(var(--sh))" opacity=".14" />
      <path d="M84 116L172 56q8-5 16 0l88 60v90q0 10-10 10H94q-10 0-10-10z" fill={C.navy} />
      <g className="animate-[float_5s_ease-in-out_infinite]">
        <rect x="104" y="42" width="152" height="140" rx="10" className="fill-card stroke-line" />
        <g fill="none" stroke={C.blue} strokeWidth="7" strokeLinecap="round">
          <path d="M168 78h-14a16 16 0 0 0 0 32h14" />
          <path d="M194 78h14a16 16 0 0 1 0 32h-14" stroke={C.coral} />
        </g>
        <path d="M181 70v-9M172 72l-5-6M190 72l5-6M181 118v9M172 116l-5 6M190 116l5 6" stroke={C.sand} strokeWidth="3.5" strokeLinecap="round" className="animate-[twinkle_1.8s_ease-in-out_infinite]" />
      </g>
      <path d="M84 118l84 58q12 8 24 0l84-58v88q0 10-10 10H94q-10 0-10-10z" fill={C.peri} />
      <path d="M84 118l84 58q12 8 24 0l84-58v88q0 10-10 10H94q-10 0-10-10z" fill="url(#scene-light)" />
    </>
  ),
  /** reminders */
  bell: (
    <>
      <ellipse cx="180" cy="222" rx="70" ry="6" fill="rgb(var(--sh))" opacity=".13" />
      <g className="origin-[180px_40px] animate-[ring_4s_ease-in-out_infinite]">
        <circle cx="180" cy="180" r="15" fill={C.coral} />
        <path d="M180 38q10 0 10 11 42 10 42 62 0 34 18 50 8 10-4 10H114q-12 0-4-10 18-16 18-50 0-52 42-62 0-11 10-11z" fill={C.sand} />
        <path d="M180 38q10 0 10 11 42 10 42 62 0 34 18 50 8 10-4 10H114q-12 0-4-10 18-16 18-50 0-52 42-62 0-11 10-11z" fill="url(#scene-light)" />
      </g>
      <path d="M84 84q-12 22 0 44M66 72q-20 34 0 68M276 84q12 22 0 44M294 72q20 34 0 68" className={`${SOFT} stroke-[3.5]! animate-[twinkle_2s_ease-in-out_infinite]`} />
    </>
  ),
  /** no more reminders */
  asleep: (
    <>
      <ellipse cx="180" cy="222" rx="70" ry="6" fill="rgb(var(--sh))" opacity=".13" />
      <circle cx="180" cy="188" r="15" fill={C.peri} />
      <path d="M180 46q10 0 10 11 42 10 42 62 0 34 18 50 8 10-4 10H114q-12 0-4-10 18-16 18-50 0-52 42-62 0-11 10-11z" fill={C.lilac} />
      <path d="M180 46q10 0 10 11 42 10 42 62 0 34 18 50 8 10-4 10H114q-12 0-4-10 18-16 18-50 0-52 42-62 0-11 10-11z" fill="url(#scene-light)" />
      <path d="M152 124q8 8 16 0M192 124q8 8 16 0" fill="none" stroke={C.navy} strokeWidth="3.5" strokeLinecap="round" />
      {[[238, 74, 16], [258, 48, 21], [284, 20, 27]].map(([x, y, s], i) => (
        <path key={x} d={`M${x} ${y}h${s * 0.8}l${s * -0.8} ${s}h${s * 0.8}`} fill="none" stroke={C.blue} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" className="dark:stroke-acc animate-[twinkle_3s_ease-in-out_infinite]" style={{ animationDelay: `${i * 0.4}s` }} />
      ))}
    </>
  ),
  /** a file that does not open */
  torn: (
    <Open>
      <path d="M92 104q34-6 68 4M92 122q34-6 68 4M92 140q34-6 50 0M200 108q34-10 68-4M218 126q20-4 50-4" className="fill-none stroke-bar" strokeWidth="5" strokeLinecap="round" />
      <path d="M288 128l-22 10 6 12-26 6 4 13-22 4-6 16q33-9 66-3z" className="fill-bar" />
      <g className="origin-[270px_170px] animate-[sway_3s_ease-in-out_infinite_alternate]">
        <path d="M300 136l-22 10 6 12-26 6 4 13-22 4-4 14q34-8 64-2z" className="fill-card stroke-line" />
        <path d="M270 184q12-2 20-1" className="fill-none stroke-bar" strokeWidth="5" strokeLinecap="round" />
      </g>
      <g transform="rotate(-24 126 164)">
        <rect x="96" y="154" width="60" height="21" rx="10.5" fill={C.peach} />
        <rect x="115" y="154" width="22" height="21" fill="#fff" fillOpacity=".5" />
      </g>
    </Open>
  ),
} satisfies Record<string, ReactNode>
export type SceneName = keyof typeof scenes

export function Scene({ name, className = 'w-[min(300px,72vw)]' }: { name: SceneName; className?: string }) {
  return (
    <svg viewBox="0 0 360 240" aria-hidden="true" className={`relative overflow-visible ${className}`}>
      <defs>
        <radialGradient id="scene-glow">
          <stop stopColor="var(--bar)" stopOpacity=".75" />
          <stop offset="1" stopColor="var(--bar)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="scene-light">
          <stop stopColor="#fff" stopOpacity=".3" />
          <stop offset=".35" stopColor="#fff" stopOpacity="0" />
          <stop offset=".65" stopColor="#141932" stopOpacity="0" />
          <stop offset="1" stopColor="#141932" stopOpacity=".16" />
        </linearGradient>
      </defs>
      <circle cx="180" cy="124" r="170" fill="url(#scene-glow)" />
      {scenes[name]}
    </svg>
  )
}
