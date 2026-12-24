import { osApiRouteRegistry } from './route-registry.generated'

export function matchOsApiRoute(segments: string[]): {
  entry: (typeof osApiRouteRegistry)[number]
  params: Record<string, string>
} | null {
  for (const entry of osApiRouteRegistry) {
    const params = matchPattern(entry.pattern, segments)
    if (params) return { entry, params }
  }
  return null
}

function matchPattern(pattern: readonly string[], segments: string[]): Record<string, string> | null {
  if (pattern.length !== segments.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < pattern.length; i++) {
    if (pattern[i] !== segments[i]) return null
  }
  return params
}