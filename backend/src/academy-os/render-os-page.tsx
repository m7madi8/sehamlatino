import { notFound } from 'next/navigation'
import type { ReactElement } from 'react'

import { osPageRegistry, type OsPageProps } from './os-page-registry.generated'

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

export async function renderOsPage(
  segments: string[],
  props: OsPageProps,
): Promise<ReactElement> {
  for (const entry of osPageRegistry) {
    const params = matchPattern(entry.pattern, segments)
    if (!params) continue
    const mod = await entry.load()
    const Page = mod.default as (props: OsPageProps) => Promise<ReactElement> | ReactElement
    const merged: OsPageProps = {
      params: Promise.resolve(params),
      searchParams: props.searchParams,
    }
    return <Page {...merged} />
  }
  notFound()
}