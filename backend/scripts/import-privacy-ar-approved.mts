/**
 * Copies approved privacy text from privacy-policy-ar.approved.txt → source (LF only, no edits).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const legalDir = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/studio/legal',
)
const approved = path.join(legalDir, 'privacy-policy-ar.approved.txt')
const source = path.join(legalDir, 'privacy-policy-ar.source.txt')

const text = readFileSync(approved, 'utf8').replace(/\r\n/g, '\n')
writeFileSync(source, text, 'utf8')
console.log(`Wrote ${source} (${text.length} chars, ${text.split('\n').length} lines)`)