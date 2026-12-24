import { redirect } from 'next/navigation'

type Params = Promise<{ id: string }>

export default async function CourseDetailRedirect({ params }: { params: Params }) {
  const { id } = await params
  redirect(`/os/courses/${id}/edit`)
}