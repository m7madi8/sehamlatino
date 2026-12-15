import libraryAr from '@/studio/content/library.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(libraryAr as StudioPageContent, 'ar', 'rtl')