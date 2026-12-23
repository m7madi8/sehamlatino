/**
 * Injects canonical privacy body HTML into seham-studio/privacy.html (between markers).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { buildPrivacyPolicyArHtml, loadPrivacyPolicyArSource } from '../src/studio/legal/privacy-policy-ar-html.ts'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const privacyHtml = path.join(root, 'seham-studio/privacy.html')
const START = '<!-- PRIVACY_BODY:BEGIN -->'
const END = '<!-- PRIVACY_BODY:END -->'

const html = buildPrivacyPolicyArHtml(loadPrivacyPolicyArSource())
const inner = `${START}
        <section class="block legal-quiet privacy-document">
          <div class="privacy-prose bodycopy legal-document">
${html}
          </div>
        </section>
${END}`

let file = readFileSync(privacyHtml, 'utf8')
if (!file.includes(START)) {
  console.error('Markers missing in privacy.html — update template first.')
  process.exit(1)
}
file = file.replace(new RegExp(`${START}[\\s\\S]*${END}`), inner)
if (!file.includes('privacy-policy.css')) {
  file = file.replace(
    '<link href="css/sl-menu.css?v=sl-menu-wine-3" rel="stylesheet"/>',
    '<link href="css/sl-menu.css?v=sl-menu-wine-3" rel="stylesheet"/>\n<link href="css/privacy-policy.css?v=privacy-editorial-1" rel="stylesheet"/>',
  )
}
writeFileSync(privacyHtml, file, 'utf8')
console.log('Updated seham-studio/privacy.html privacy body')