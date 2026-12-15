import selfTrainingAr from '@/studio/content/self-training.ar.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(selfTrainingAr as StudioPageContent, 'ar', 'rtl')