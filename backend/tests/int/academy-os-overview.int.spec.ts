// @vitest-environment node
import config from '@/payload.config'
import { loadOverviewMetrics } from '@/academy-os/lib/dashboard-metrics'
import { getPayload, type Payload } from 'payload'
import { describe, it, beforeAll, expect } from 'vitest'

let payload: Payload

describe('Academy OS overview metrics', () => {
  beforeAll(async () => {
    payload = await getPayload({ config: await config })
  })

  it('loads metrics without throwing and returns numeric totals', async () => {
    const metrics = await loadOverviewMetrics(payload)
    expect(metrics.activeStudents).toBeGreaterThanOrEqual(0)
    expect(metrics.pendingOrders).toBeGreaterThanOrEqual(0)
    expect(metrics.revenueByCurrency.ILS.paidOrders).toBeGreaterThanOrEqual(0)
  })
})