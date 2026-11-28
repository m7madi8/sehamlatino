/**
 * CLI entry for durable notification dispatch (cron / Railway / Render worker).
 *
 * Requires NOTIFICATION_WORKER_SECRET only when using HTTP trigger; this CLI runs in-process.
 */
import config from '@/payload.config'
import { runNotificationWorker } from '@/services/notification-worker'
import { getPayload } from 'payload'

const payload = await getPayload({ config: await config })
const summary = await runNotificationWorker(payload, { workerId: `cli-${process.pid}` })
console.log(JSON.stringify({ status: 'ok', summary }))