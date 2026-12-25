import { academyV1RouteRegistry } from './route-registry.generated'

type RegistryEntry = (typeof academyV1RouteRegistry)[number]

export type MatchedAcademyV1Route = {
  entry: RegistryEntry
  params: Record<string, string>
}

export function matchAcademyV1Route(segments: string[]): MatchedAcademyV1Route | null {
  const entries = [...academyV1RouteRegistry].sort(compareRouteSpecificity)
  for (const entry of entries) {
    const params = matchPattern(entry.pattern, segments)
    if (params) return { entry, params }
  }
  return null
}

function compareRouteSpecificity(a: RegistryEntry, b: RegistryEntry): number {
  const length = Math.min(a.pattern.length, b.pattern.length)
  for (let i = 0; i < length; i++) {
    const aIsLiteral = !a.pattern[i]!.startsWith(':')
    const bIsLiteral = !b.pattern[i]!.startsWith(':')
    if (aIsLiteral !== bIsLiteral) return aIsLiteral ? -1 : 1
  }
  return 0
}

function matchPattern(pattern: readonly string[], segments: string[]): Record<string, string> | null {
  if (pattern.length !== segments.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < pattern.length; i++) {
    const token = pattern[i]!
    const value = segments[i]!
    if (token.startsWith(':')) {
      params[token.slice(1)] = value
      continue
    }
    if (token !== value) return null
  }
  return params
}
