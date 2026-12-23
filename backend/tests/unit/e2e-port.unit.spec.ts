import { createServer } from 'node:net'

import { afterEach, describe, expect, it } from 'vitest'

import { isPortListening } from '../../scripts/e2e-port'

describe('e2e port probe', () => {
  const servers: ReturnType<typeof createServer>[] = []

  afterEach(() => {
    for (const server of servers) server.close()
    servers.length = 0
  })

  it('detects a listening loopback port', async () => {
    const server = createServer()
    servers.push(server)
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const port = (server.address() as { port: number }).port
    const listening = await isPortListening('127.0.0.1', port)
    expect(listening).toBe(true)
  })

  it('returns false when nothing listens', async () => {
    const free = await isPortListening('127.0.0.1', 31999)
    expect(free).toBe(false)
  })
})