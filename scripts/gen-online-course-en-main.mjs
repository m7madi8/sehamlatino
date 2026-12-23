/**
 * One-off: extract AR main rail from online-course.html for manual EN merge.
 * Run: node scripts/gen-online-course-en-main.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const ar = fs.readFileSync(path.join(root, 'seham-studio/online-course.html'), 'utf8')
const start = ar.indexOf('<nav aria-label="أقسام الدورة"')
const end = ar.indexOf('</main>', start)
console.log(ar.slice(start, end))