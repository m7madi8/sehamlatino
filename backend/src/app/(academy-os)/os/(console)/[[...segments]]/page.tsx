import { renderOsPage } from '@/academy-os/render-os-page'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ segments?: string[] }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

export default async function OsCatchAllPage(props: Props) {
  const { segments } = await props.params
  return renderOsPage(segments ?? [], {
    searchParams: props.searchParams,
    params: Promise.resolve({}),
  })
}
