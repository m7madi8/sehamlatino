import { describe, expect, it } from 'vitest'

import {
  classifyServiceCategory,
  fetchAllServiceRequestPages,
  filterAndPaginateServiceRequests,
} from '@/academy-os/lib/service-category'

describe('Academy OS service category mapping', () => {
  it('maps actual service kinds and package identifiers to the six request categories', () => {
    expect(classifyServiceCategory({
      serviceKind: 'private_lesson_offering',
      serviceSlug: 'lady-style-single',
      packageIdentifier: 'in-person-private-single',
    })).toBe('in_person_individual')
    expect(classifyServiceCategory({
      serviceKind: 'studio_offering',
      offeringKind: 'in_person_course',
      serviceSlug: 'bachata-lady-style-in-person',
    })).toBe('in_person_group')
    expect(classifyServiceCategory({ serviceKind: 'online_course' })).toBe('online')
    expect(classifyServiceCategory({
      serviceKind: 'studio_offering',
      packageIdentifier: 'in-person-couples-pack-8',
    })).toBe('couples_dance')
    expect(classifyServiceCategory({
      serviceKind: 'studio_offering',
      offeringKind: 'self_development',
    })).toBe('personal_development')
    expect(classifyServiceCategory({
      serviceKind: 'private_lesson_offering',
      packageIdentifier: 'friends-workshop',
    })).toBe('in_person_group')
    expect(classifyServiceCategory({
      serviceKind: 'private_lesson_offering',
      packageIdentifier: 'lady-style-pack-5',
    })).toBe('online')
  })

  it('uses available stored service/package data for older requests and retains unknown rows', () => {
    expect(classifyServiceCategory({
      serviceKind: 'studio_offering',
      serviceSlug: 'self-development',
    })).toBe('personal_development')
    expect(classifyServiceCategory({
      serviceKind: 'studio_offering',
      notes: 'Selected package: Couples private package [in-person-couples-private]',
    })).toBe('couples_dance')
    expect(classifyServiceCategory({
      serviceKind: 'studio_offering',
      offeringKind: 'bundle',
      serviceSlug: 'legacy-bundle-x',
    })).toBe('other')
    expect(classifyServiceCategory({})).toBe('other')
  })

  it('combines category, search, status, and pagination without dropping matching rows', () => {
    const rows = [
      { id: 1, category: 'online' as const, status: 'new', fullName: 'Maya Online', requestReference: 'REG-1' },
      { id: 2, category: 'online' as const, status: 'paid', fullName: 'Maya Online', requestReference: 'REG-2' },
      { id: 3, category: 'online' as const, status: 'new', fullName: 'Maya Online', requestReference: 'REG-3' },
      { id: 4, category: 'other' as const, status: 'new', fullName: 'Maya Online', requestReference: 'REG-4' },
      { id: 5, category: 'online' as const, status: 'new', fullName: 'Lina Online', requestReference: 'REG-5' },
    ]
    const page = filterAndPaginateServiceRequests(
      rows,
      { category: 'online', status: 'new', query: 'maya', page: 2, limit: 1 },
      (row) => row.category,
    )
    expect(page.totalDocs).toBe(2)
    expect(page.totalPages).toBe(2)
    expect(page.docs.map((row) => row.id)).toEqual([3])
  })

  it('fetches every Payload page before applying an in-memory category filter', async () => {
    const fetchedPages: number[] = []
    const rows = await fetchAllServiceRequestPages(async (page) => {
      fetchedPages.push(page)
      return {
        docs: [`row-${page}`],
        totalPages: 7,
      }
    })
    expect(fetchedPages.sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(rows).toHaveLength(7)
  })
})
