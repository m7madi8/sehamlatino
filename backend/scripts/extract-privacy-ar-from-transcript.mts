/**
 * Pull approved privacy policy from the t226u user message in the session transcript.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const transcript =
  'C:/Users/eslam/.cursor/projects/d-completed-seham/agent-transcripts/ddb9b3fb-39bc-46f7-891a-1fbc82ceee35/ddb9b3fb-39bc-46f7-891a-1fbc82ceee35.jsonl'

const marker = 'سياسة الخصوصيّة\n'
const outgoing = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/studio/legal/privacy-policy-ar.approved.txt',
)

function extract(): string {
  const lines = readFileSync(transcript, 'utf8').split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]
    if (!line.includes('t226u') || !line.includes('سياسة الخصوصي')) continue
    const row = JSON.parse(line) as {
      message?: { content?: Array<{ type: string; text?: string }> }
    }
    const text = row.message?.content?.find((c) => c.type === 'text')?.text ?? ''
    const start = text.indexOf(marker)
    if (start < 0) continue
    let body = text.slice(start)
    const end = body.lastIndexOf('</user_query>')
    if (end > 0) body = body.slice(0, end)
    return body.replace(/\r\n/g, '\n').trim() + '\n'
  }
  throw new Error('Could not find t226u privacy text in transcript')
}

const text = extract()
writeFileSync(outgoing, text, 'utf8')
console.log(`Wrote ${outgoing} (${text.length} chars)`)