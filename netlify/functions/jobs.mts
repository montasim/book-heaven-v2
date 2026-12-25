/* Netlify stops the server between visits, so this calls the regular jobs (reminders, waiting emails, clean-up). */
export default async () => {
  const r = await fetch(`${process.env.URL}/api/jobs`, { method: 'POST', headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } })
  if (!r.ok) throw new Error(`The jobs answered ${r.status}`)
}

export const config = { schedule: '*/5 * * * *' }
