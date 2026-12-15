import selfTrainingEn from '@/studio/content/self-training.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(selfTrainingEn as StudioPageContent, 'en', 'ltr')