import { GET as healthGET } from '@/server/ops-probes/health'
import { GET as readyGET } from '@/server/ops-probes/ready'

import { describe, it, expect } from 'vitest'

describe('Health endpoints', () => {
  it('GET /api/health returns ok without database details', async () => {
    const response = await healthGET()
    expect(response.status).toBe(200)
    const body = await response.json()
    expect(body.status).toBe('ok')
    expect(body.service).toBe('seham-academy-os')
    expect(body).not.toHaveProperty('DATABASE_URL')
  })

  it('GET /api/ready reflects database availability', async () => {
    const response = await readyGET()
    const body = await response.json()
    expect([200, 503]).toContain(response.status)
    expect(body.service).toBe('seham-academy-os')
    expect(body.checks).toBeDefined()
    if (response.status === 200) {
      expect(body.checks.database).toBe('ok')
    }
  })
})