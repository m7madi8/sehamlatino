export function parsePageParam(value: string | undefined | null, maxPage = 10_000): number {
  const n = Number(value ?? '1')
  if (!Number.isFinite(n) || n < 1) return 1
  return Math.min(Math.floor(n), maxPage)
}

export function pageToSkip(page: number, limit: number): number {
  return (page - 1) * limit
}