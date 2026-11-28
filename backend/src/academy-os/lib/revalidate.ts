import { revalidatePath } from 'next/cache'

export function safeRevalidate(path: string) {
  try {
    revalidatePath(path)
  } catch {
    // No-op outside Next.js request context (e.g. isolated vitest).
  }
}