/**
 * One-shot: point all studio marketing route handlers at createStudioFileGet.
 * Run from repo: npx tsx backend/scripts/rewrite-studio-routes-to-file.mts
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const app = path.join(root, 'src/app')

const ROUTES: Array<{ routeFile: string; source: string; status?: number }> = [
  { routeFile: '(studio-rtl)/route.ts', source: 'index.html' },
  { routeFile: '(studio-rtl)/index.html/route.ts', source: 'index.html' },
  { routeFile: '(studio-rtl)/about.html/route.ts', source: 'about.html' },
  { routeFile: '(studio-rtl)/accessibility.html/route.ts', source: 'accessibility.html' },
  { routeFile: '(studio-rtl)/account.html/route.ts', source: 'account.html' },
  { routeFile: '(studio-rtl)/checkout.html/route.ts', source: 'checkout.html' },
  { routeFile: '(studio-rtl)/classes.html/route.ts', source: 'classes.html' },
  { routeFile: '(studio-rtl)/classes-couples.html/route.ts', source: 'classes-couples.html' },
  { routeFile: '(studio-rtl)/classes-groups.html/route.ts', source: 'classes-groups.html' },
  { routeFile: '(studio-rtl)/classes-individual.html/route.ts', source: 'classes-individual.html' },
  { routeFile: '(studio-rtl)/coaching.html/route.ts', source: 'coaching.html' },
  { routeFile: '(studio-rtl)/contact.html/route.ts', source: 'contact.html' },
  { routeFile: '(studio-rtl)/courses.html/route.ts', source: 'courses.html' },
  { routeFile: '(studio-rtl)/faq.html/route.ts', source: 'faq.html' },
  { routeFile: '(studio-rtl)/gift.html/route.ts', source: 'gift.html' },
  { routeFile: '(studio-rtl)/lesson.html/route.ts', source: 'lesson.html' },
  { routeFile: '(studio-rtl)/library.html/route.ts', source: 'library.html' },
  { routeFile: '(studio-rtl)/membership.html/route.ts', source: 'membership.html' },
  { routeFile: '(studio-rtl)/online-course.html/route.ts', source: 'online-course.html' },
  { routeFile: '(studio-rtl)/privacy.html/route.ts', source: 'privacy.html' },
  { routeFile: '(studio-rtl)/redeem-gift.html/route.ts', source: 'redeem-gift.html' },
  { routeFile: '(studio-rtl)/register.html/route.ts', source: 'register.html' },
  { routeFile: '(studio-rtl)/self-training.html/route.ts', source: 'self-training.html' },
  { routeFile: '(studio-rtl)/videos.html/route.ts', source: 'videos.html' },
  { routeFile: '(studio-rtl)/404.html/route.ts', source: '404.html', status: 404 },
  { routeFile: '(studio-ltr)/en/route.ts', source: 'en/index.html' },
  { routeFile: '(studio-ltr)/en/index.html/route.ts', source: 'en/index.html' },
  { routeFile: '(studio-ltr)/en/about.html/route.ts', source: 'en/about.html' },
  { routeFile: '(studio-ltr)/en/accessibility.html/route.ts', source: 'en/accessibility.html' },
  { routeFile: '(studio-ltr)/en/account.html/route.ts', source: 'en/account.html' },
  { routeFile: '(studio-ltr)/en/checkout.html/route.ts', source: 'en/checkout.html' },
  { routeFile: '(studio-ltr)/en/classes.html/route.ts', source: 'en/classes.html' },
  { routeFile: '(studio-ltr)/en/classes-couples.html/route.ts', source: 'en/classes-couples.html' },
  { routeFile: '(studio-ltr)/en/classes-groups.html/route.ts', source: 'en/classes-groups.html' },
  { routeFile: '(studio-ltr)/en/classes-individual.html/route.ts', source: 'en/classes-individual.html' },
  { routeFile: '(studio-ltr)/en/coaching.html/route.ts', source: 'en/coaching.html' },
  { routeFile: '(studio-ltr)/en/contact.html/route.ts', source: 'en/contact.html' },
  { routeFile: '(studio-ltr)/en/courses.html/route.ts', source: 'en/courses.html' },
  { routeFile: '(studio-ltr)/en/faq.html/route.ts', source: 'en/faq.html' },
  { routeFile: '(studio-ltr)/en/gift.html/route.ts', source: 'en/gift.html' },
  { routeFile: '(studio-ltr)/en/lesson.html/route.ts', source: 'en/lesson.html' },
  { routeFile: '(studio-ltr)/en/library.html/route.ts', source: 'en/library.html' },
  { routeFile: '(studio-ltr)/en/membership.html/route.ts', source: 'en/membership.html' },
  { routeFile: '(studio-ltr)/en/online-course.html/route.ts', source: 'en/online-course.html' },
  { routeFile: '(studio-ltr)/en/privacy.html/route.ts', source: 'en/privacy.html' },
  { routeFile: '(studio-ltr)/en/redeem-gift.html/route.ts', source: 'en/redeem-gift.html' },
  { routeFile: '(studio-ltr)/en/register.html/route.ts', source: 'en/register.html' },
  { routeFile: '(studio-ltr)/en/self-training.html/route.ts', source: 'en/self-training.html' },
  { routeFile: '(studio-ltr)/en/videos.html/route.ts', source: 'en/videos.html' },
]

const template = (source: string, status?: number) => {
  const statusExport = status === 404 ? `\nexport const GET = createStudioFileGet('${source}', 404)` : `\nexport const GET = createStudioFileGet('${source}')`
  return `import { createStudioFileGet } from '@/studio/create-studio-route'${statusExport}\n`
}

for (const { routeFile, source, status } of ROUTES) {
  const dest = path.join(app, routeFile)
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, template(source, status), 'utf8')
  console.log('wrote', routeFile, '->', source)
}

const removePaths = [
  path.join(app, '(studio-rtl)/layout.tsx'),
  path.join(app, '(studio-rtl)/page.tsx'),
  path.join(app, '(studio-rtl)/index.html/page.tsx'),
  path.join(app, '(studio-ltr)/en/layout.tsx'),
  path.join(app, '(studio-ltr)/en/page.tsx'),
  path.join(app, '(studio-ltr)/en/index.html/page.tsx'),
]
for (const p of removePaths) {
  if (fs.existsSync(p)) {
    fs.unlinkSync(p)
    console.log('removed', path.relative(app, p))
  }
}