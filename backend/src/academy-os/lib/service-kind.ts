import type { ServiceKind } from '@/academy-os/lib/os-routes'

/** UI-only classification from offering slug/title — no schema change. */
export function classifyServiceKind(slug?: string | null, title?: string | null): ServiceKind {
  const hay = `${slug ?? ''} ${title ?? ''}`.toLowerCase()
  if (/coach|coaching|حياة/.test(hay)) return 'life_coaching'
  if (/in[-_ ]?person|studio|وجاه|حضوري/.test(hay)) return 'in_person'
  if (/online|أونلاين|اونلاين|zoom/.test(hay)) return 'online'
  return 'private_couple'
}
