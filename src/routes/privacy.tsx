import { createFileRoute } from '@tanstack/react-router'
import { Law } from '#/components/law.tsx'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/privacy')({ head: titled('Privacy'), component: () => <Law doc="privacy" /> })
