export const SERVICE_CATEGORIES = [
  'in_person_individual',
  'in_person_group',
  'online',
  'couples_dance',
  'personal_development',
  'other',
] as const

export type ServiceCategory = (typeof SERVICE_CATEGORIES)[number]

export const SERVICE_CATEGORY_LABELS = {
  in_person_individual: 'serviceCategoryInPersonIndividual',
  in_person_group: 'serviceCategoryInPersonGroup',
  online: 'serviceCategoryOnline',
  couples_dance: 'serviceCategoryCouplesDance',
  personal_development: 'serviceCategoryPersonalDevelopment',
  other: 'serviceCategoryOther',
} as const

export const SERVICE_OFFERING_KIND_LABELS = {
  in_person_course: 'serviceOfferingKindInPersonCourse',
  in_person_class: 'serviceOfferingKindInPersonClass',
  self_development: 'serviceOfferingKindSelfDevelopment',
  bundle: 'serviceOfferingKindBundle',
} as const

export type ServiceCategoryInput = {
  serviceKind?: string | null
  serviceSlug?: string | null
  serviceTitle?: string | null
  offeringKind?: string | null
  packageIdentifier?: string | null
  packageTitle?: string | null
  notes?: string | null
}

function normalized(value?: string | null): string {
  return String(value ?? '').trim().toLowerCase()
}

export function classifyServiceCategory(input: ServiceCategoryInput): ServiceCategory {
  const serviceKind = normalized(input.serviceKind)
  const offeringKind = normalized(input.offeringKind)
  const packageId = normalized(input.packageIdentifier)
  const serviceSlug = normalized(input.serviceSlug)
  const text = [
    input.serviceSlug,
    input.serviceTitle,
    input.packageIdentifier,
    input.packageTitle,
    input.notes,
  ]
    .map(normalized)
    .join(' ')

  // This explicit package namespace is used by the couples registration flow.
  if (/in-person-couples-[a-z0-9-]+|\bcouples?\b|زوج|أزواج|الازواج/.test(text)) {
    return 'couples_dance'
  }

  if (offeringKind === 'self_development' || serviceSlug.includes('self-development')) {
    return 'personal_development'
  }

  if (/^in-person-(private|individual)(-|$)|^private-(single|individual)(-|$)/.test(packageId)) {
    return 'in_person_individual'
  }

  if (
    offeringKind === 'in_person_course' ||
    offeringKind === 'in_person_class' ||
    /friends-workshop|in-person-(group|course|class)|workshop/.test(`${packageId} ${serviceSlug}`) ||
    /-in-person$/.test(serviceSlug)
  ) {
    return 'in_person_group'
  }

  if (
    serviceKind === 'online_course' ||
    /(?:^|[-_ ])online(?:[-_ ]|$)|zoom/.test(text) ||
    /^lady-style-(single|pack-5|pack-10)$/.test(packageId || serviceSlug) ||
    /^lady-style-(single|pack-5|pack-10)$/.test(serviceSlug)
  ) {
    return 'online'
  }

  return 'other'
}

export type ServiceRequestSearchFields = {
  status?: string | null
  fullName?: string | null
  email?: string | null
  whatsappE164?: string | null
  requestReference?: string | null
  location?: string | null
  customerNotes?: string | null
}

export function filterAndPaginateServiceRequests<T extends ServiceRequestSearchFields>(
  rows: readonly T[],
  options: {
    category?: ServiceCategory
    status?: string
    query?: string
    page?: number
    limit?: number
    searchText?: (row: T) => string
  },
  classify: (row: T) => ServiceCategory,
): { docs: T[]; totalDocs: number; totalPages: number } {
  const query = options.query?.trim().toLocaleLowerCase() ?? ''
  const category = options.category
  const filtered = rows.filter((row) => {
    if (options.status && row.status !== options.status) return false
    if (category && classify(row) !== category) return false
    if (!query) return true
    const builtIn = [
      row.fullName,
      row.email,
      row.whatsappE164,
      row.requestReference,
      row.location,
      row.customerNotes,
    ].join(' ')
    const phoneDigits = String(row.whatsappE164 ?? '').replace(/\D/g, '')
    const queryDigits = query.replace(/\D/g, '')
    return (
      `${builtIn} ${options.searchText?.(row) ?? ''}`.toLocaleLowerCase().includes(query) ||
      (queryDigits.length > 0 && phoneDigits.includes(queryDigits))
    )
  })
  const page = Math.max(1, Math.trunc(options.page ?? 1))
  const limit = Math.max(1, Math.trunc(options.limit ?? 25))
  const totalDocs = filtered.length
  return {
    docs: filtered.slice((page - 1) * limit, page * limit),
    totalDocs,
    totalPages: Math.ceil(totalDocs / limit),
  }
}

export async function fetchAllServiceRequestPages<T>(
  findPage: (page: number) => Promise<{ docs: T[]; totalPages?: number | null }>,
): Promise<T[]> {
  const first = await findPage(1)
  const pageCount = Math.max(1, first.totalPages ?? 1)
  const rest: T[][] = []
  for (let start = 2; start <= pageCount; start += 5) {
    const batch = await Promise.all(
      Array.from({ length: Math.min(5, pageCount - start + 1) }, (_, index) => findPage(start + index)),
    )
    rest.push(...batch.map((page) => page.docs))
  }
  return [first.docs, ...rest].flat()
}

