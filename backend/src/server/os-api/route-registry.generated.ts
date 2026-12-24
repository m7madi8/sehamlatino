/* eslint-disable */
export const osApiRouteRegistry = [
  { pattern: ["auth","login"], load: () => import('./routes/auth/login') },
  { pattern: ["auth","logout"], load: () => import('./routes/auth/logout') },
  { pattern: ["locale"], load: () => import('./routes/locale') },
  { pattern: ["reports","revenue.csv"], load: () => import('./routes/reports/revenue.csv') },
] as const
