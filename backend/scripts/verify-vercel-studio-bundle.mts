/**
 * Validates Vercel-relevant studio deploy artifacts (run from backend/ after `npm run build`).
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const mirrorRoot = path.join(backendRoot, 'studio-html-mirror')
const nextServer = path.join(backendRoot, '.next/server')

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex')
}

function listHtml(relativeDir: string): string[] {
  const dir = path.join(mirrorRoot, relativeDir)
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir).filter((f) => f.endsWith('.html'))
}

function nftFiles(dir: string, acc: string[] = []): string[] {
  if (!fs.existsSync(dir)) return acc
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name)
    if (name.isDirectory()) nftFiles(full, acc)
    else if (name.name.endsWith('.nft.json')) acc.push(full)
  }
  return acc
}

function main(): void {
  const errors: string[] = []

  const syncStudioSource = path.resolve(backendRoot, '..', 'seham-studio')
  if (!fs.existsSync(syncStudioSource)) {
    errors.push(
      `seham-studio not at ${syncStudioSource} — Vercel build will fail studio:sync-public unless repo includes sibling folder`,
    )
  } else {
    console.log('sync source (build-time):', syncStudioSource)
  }

  if (!fs.existsSync(mirrorRoot)) {
    errors.push('studio-html-mirror/ missing — run npm run studio:sync-public')
  } else {
    const ar = listHtml('')
    const en = listHtml('en')
    if (!ar.includes('index.html')) errors.push('mirror missing index.html')
    if (!en.includes('index.html')) errors.push('mirror missing en/index.html')
    if (!ar.includes('404.html')) errors.push('mirror missing 404.html')
    console.log(`mirror HTML: ${ar.length} ar root, ${en.length} en/`)
  }

  const publicDirs = ['css', 'js', 'img', 'assets', 'vendor'] as const
  for (const d of publicDirs) {
    if (!fs.existsSync(path.join(backendRoot, 'public', d))) {
      errors.push(`public/${d} missing after sync`)
    }
  }

  const nfts = nftFiles(nextServer)
  let tracedMirror = 0
  for (const nft of nfts) {
    const raw = fs.readFileSync(nft, 'utf8')
    if (raw.includes('studio-html-mirror')) tracedMirror++
  }
  console.log(`NFT manifests referencing studio-html-mirror: ${tracedMirror}/${nfts.length}`)
  if (tracedMirror === 0) {
    errors.push('no .nft.json includes studio-html-mirror — Vercel lambdas will miss HTML files')
  }

  const requiredPublic = ['robots.txt', 'sitemap.xml'] as const
  for (const f of requiredPublic) {
    if (!fs.existsSync(path.join(backendRoot, 'public', f))) {
      errors.push(`public/${f} missing`)
    }
  }

  if (fs.existsSync(path.join(mirrorRoot, 'index.html'))) {
    console.log('mirror index.html sha256', sha256(fs.readFileSync(path.join(mirrorRoot, 'index.html'))))
  }

  if (errors.length) {
    console.error('VERIFY FAILED:\n' + errors.map((e) => ` - ${e}`).join('\n'))
    process.exit(1)
  }
  console.log('VERIFY OK — mirror, public assets, and NFT tracing look Vercel-ready.')
}

main()