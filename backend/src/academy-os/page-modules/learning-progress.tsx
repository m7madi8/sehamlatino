import { redirect } from 'next/navigation'

import { studentsHref } from '@/academy-os/lib/os-routes'

export default function LearningProgressRedirect() {
  redirect(studentsHref('progress'))
}
