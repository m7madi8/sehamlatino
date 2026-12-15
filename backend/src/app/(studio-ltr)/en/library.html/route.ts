import libraryEn from '@/studio/content/library.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(libraryEn as StudioPageContent, 'en', 'ltr')