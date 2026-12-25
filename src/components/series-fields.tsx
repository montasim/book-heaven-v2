import { allSeries } from '#/lib/series.ts'
import { useApp } from './app.tsx'
import { Field } from './ui.tsx'

/** The series of a book and which part it is. `part` is what was typed. */
export function SeriesFields({ series, part, onChange }: { series: string; part: string; onChange: (p: { series?: string; part?: string }) => void }) {
  const { v } = useApp()
  return (
    <>
      <Field label="Series">
        <input className="field" list="series" autoComplete="off" maxLength={200} value={series} onChange={(e) => onChange({ series: e.target.value })} />
        <datalist id="series">
          {allSeries(v.items).map((s) => (
            <option key={s.name} value={s.name} />
          ))}
        </datalist>
      </Field>
      <Field label="Part">
        <input className="field" inputMode="decimal" autoComplete="off" maxLength={6} disabled={!series.trim()} value={part} onChange={(e) => onChange({ part: e.target.value.replace(',', '.').replace(/[^\d০-৯.]/g, '') })} />
      </Field>
    </>
  )
}
