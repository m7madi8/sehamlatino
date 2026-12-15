import onlineCourseAr from '@/studio/content/online-course.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(onlineCourseAr as StudioPageContent, 'ar', 'rtl')