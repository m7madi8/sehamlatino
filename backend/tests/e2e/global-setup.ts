import { runE2eBootstrap } from '../../scripts/e2e-bootstrap-core'

export default async function globalSetup(): Promise<void> {
  if (process.env.E2E_SKIP_GLOBAL_BOOTSTRAP === '1') {
    console.log('[e2e globalSetup] Skipped (bootstrap handled by webServer).')
    return
  }
  await runE2eBootstrap()
}