import accountEn from '@/studio/content/account.en.json'
import { createStudioHtmlGet } from '@/studio/create-studio-route'
import type { StudioPageContent } from '@/studio/types'

export const GET = createStudioHtmlGet(accountEn as StudioPageContent, 'en', 'ltr')