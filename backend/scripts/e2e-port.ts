import net from 'node:net'

/** Returns true when something is already accepting TCP connections on host:port. */
export function isPortListening(host: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port })
    const done = (listening: boolean) => {
      socket.removeAllListeners()
      socket.destroy()
      resolve(listening)
    }
    socket.once('connect', () => done(true))
    socket.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'ECONNREFUSED') done(false)
      else done(false)
    })
    socket.setTimeout(1500, () => done(false))
  })
}

export async function assertPortFree(host: string, port: number, label: string): Promise<void> {
  if (await isPortListening(host, port)) {
    console.error(`[e2e] ${label}: port ${port} on ${host} is already in use. Stop the other process and retry.`)
    process.exit(1)
  }
}