/** Server-side PDF bytes for commerce invoices (notification worker only). */

import type { Browser } from 'playwright-core'

export type PdfRenderResult =
  | { ok: true; buffer: Buffer }
  | { ok: false; reason: string }

const PDF_CONTENT_TIMEOUT_MS = 45_000

let loggedPdfBackend: string | null = null

/** Vercel / AWS Lambda — no local Chrome install. */
export function isServerlessPdfEnvironment(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return (
    env.VERCEL === '1' ||
    Boolean(env.VERCEL_ENV) ||
    Boolean(env.AWS_LAMBDA_FUNCTION_NAME || env.AWS_EXECUTION_ENV)
  )
}

function logBackend(label: string): void {
  if (loggedPdfBackend) return
  loggedPdfBackend = label
  console.info(`[commerce-invoice-pdf] backend=${label}`)
}

function validatePdfBuffer(buffer: Buffer): PdfRenderResult {
  if (buffer.length < 100) {
    return { ok: false, reason: 'pdf_too_small' }
  }
  const header = buffer.subarray(0, 4).toString('ascii')
  if (header !== '%PDF') {
    return { ok: false, reason: 'invalid_pdf_signature' }
  }
  return { ok: true, buffer }
}

/** Sparticuz + puppeteer-core (recommended for Lambda/Vercel). */
async function renderServerlessPdf(html: string): Promise<PdfRenderResult> {
  let browser: Awaited<ReturnType<(typeof import('puppeteer-core'))['default']['launch']>> | undefined
  try {
    const puppeteer = await import('puppeteer-core')
    const chromiumPack = (await import('@sparticuz/chromium')).default
    chromiumPack.setGraphicsMode = false
    const executablePath = await chromiumPack.executablePath()
    logBackend('sparticuz-chromium-puppeteer')
    const launchArgs = await puppeteer.default.defaultArgs({
      args: chromiumPack.args,
      headless: 'shell',
    })
    browser = await puppeteer.default.launch({
      args: launchArgs,
      executablePath,
      headless: 'shell',
    })
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: PDF_CONTENT_TIMEOUT_MS })
    const pdf = await page.pdf({ format: 'a4', printBackground: true })
    return validatePdfBuffer(Buffer.from(pdf))
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'pdf_render_failed'
    return { ok: false, reason }
  } finally {
    if (browser) {
      try {
        await browser.close()
      } catch {
        /* ignore */
      }
    }
  }
}

/** Launch Chromium for HTML → PDF. Local dev uses Chrome or Playwright cache. */
export async function launchPdfBrowser(
  env: Record<string, string | undefined> = process.env,
): Promise<Browser> {
  const { chromium } = await import('playwright-core')

  if (isServerlessPdfEnvironment(env)) {
    throw new Error('launchPdfBrowser_unavailable_on_serverless')
  }

  try {
    logBackend('playwright-core-chrome-channel')
    return chromium.launch({ channel: 'chrome', headless: true })
  } catch {
    /* fall through */
  }

  try {
    const pw = await import('@playwright/test')
    logBackend('playwright-test-bundled-chromium')
    return pw.chromium.launch()
  } catch (err) {
    const message = err instanceof Error ? err.message : 'browser_launch_failed'
    throw new Error(`pdf_browser_unavailable:${message}`)
  }
}

export async function renderHtmlToPdfBuffer(html: string): Promise<PdfRenderResult> {
  if (!html.trim()) return { ok: false, reason: 'empty_html' }
  if (isServerlessPdfEnvironment()) {
    return renderServerlessPdf(html)
  }

  let browser: Browser | undefined
  try {
    browser = await launchPdfBrowser()
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'domcontentloaded', timeout: PDF_CONTENT_TIMEOUT_MS })
    const pdf = await page.pdf({
      format: 'A4',
      printBackground: true,
    })
    return validatePdfBuffer(Buffer.from(pdf))
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'pdf_render_failed'
    return { ok: false, reason }
  } finally {
    if (browser) {
      try {
        await browser.close()
      } catch {
        /* ignore */
      }
    }
  }
}

/** @deprecated Use PdfRenderResult — kept for callers migrating. */
export async function renderHtmlToPdfBufferOrNull(html: string): Promise<Buffer | null> {
  const result = await renderHtmlToPdfBuffer(html)
  return result.ok ? result.buffer : null
}