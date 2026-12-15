import onlineCourseEn from '@/studio/content/online-course.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(onlineCourseEn as StudioPageContent, 'en', 'ltr')