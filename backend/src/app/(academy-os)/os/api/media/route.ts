import { resolveAdminFromRequest } from '@/lib/admin-request'
import { getPayloadInstance } from '@/lib/payload-proxy'

export async function POST(request: Request) {
  const payload = await getPayloadInstance()
  const admin = await resolveAdminFromRequest(payload, request)
  if (!admin) return Response.json({ message: 'Forbidden' }, { status: 403 })

  const form = await request.formData()
  const file = form.get('file')
  const usage = String(form.get('usage') ?? 'course-cover')
  const alt = String(form.get('alt') ?? 'Course cover').trim() || 'Course cover'

  if (!(file instanceof Blob)) {
    return Response.json({ message: 'File required' }, { status: 400 })
  }

  const name = file instanceof File ? file.name : 'upload.jpg'
  const buffer = Buffer.from(await file.arrayBuffer())

  const created = await payload.create({
    collection: 'media',
    data: {
      alt,
      usage: usage === 'course-cover' ? 'course-cover' : 'marketing',
    },
    file: {
      data: buffer,
      mimetype: file.type || 'application/octet-stream',
      name,
      size: buffer.length,
    },
    user: admin,
    overrideAccess: false,
  })

  return Response.json({
    id: created.id,
    url: created.url,
    thumbnailURL: created.thumbnailURL,
  })
}