import { createFileRoute } from '@tanstack/react-router'
import { Law } from '#/components/law.tsx'
import { titled } from '#/lib/title.ts'

export const Route = createFileRoute('/terms')({ head: titled('Terms'), component: () => <Law doc="terms" /> })
