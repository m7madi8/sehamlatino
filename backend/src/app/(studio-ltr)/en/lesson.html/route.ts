import lessonEn from '@/studio/content/lesson.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(lessonEn as StudioPageContent, 'en', 'ltr')