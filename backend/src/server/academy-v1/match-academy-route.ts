import { academyV1RouteRegistry } from './route-registry.generated'

type RegistryEntry = (typeof academyV1RouteRegistry)[number]

export type MatchedAcademyV1Route = {
  entry: RegistryEntry
  params: Record<string, string>
}

export function matchAcademyV1Route(segments: string[]): MatchedAcademyV1Route | null {
  for (const entry of academyV1RouteRegistry) {
    const params = matchPattern(entry.pattern, segments)
    if (params) return { entry, params }
  }
  return null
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