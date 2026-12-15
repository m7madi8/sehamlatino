import lessonAr from '@/studio/content/lesson.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(lessonAr as StudioPageContent, 'ar', 'rtl')