import coursesAr from '@/studio/content/courses.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(coursesAr as StudioPageContent, 'ar', 'rtl')