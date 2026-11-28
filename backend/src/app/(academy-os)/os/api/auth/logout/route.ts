import { USERS_COLLECTION } from '@/lib/constants'
import { proxyPayloadCollectionPost } from '@/lib/payload-proxy'

export async function POST(request: Request) {
  return proxyPayloadCollectionPost(request, USERS_COLLECTION, 'logout', {})
}