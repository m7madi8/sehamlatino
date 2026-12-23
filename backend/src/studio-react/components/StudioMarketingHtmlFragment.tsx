type Props = {
  html: string
  /** Legacy studio scripts (preloader, etc.) mutate this HTML before React hydrates. */
  suppressHydrationWarning?: boolean
}

/** Renders literal marketing HTML siblings without an extra layout box. */
export function StudioMarketingHtmlFragment({
  html,
  suppressHydrationWarning = false,
}: Props) {
  return (
    <div
      className="studio-marketing-html-fragment"
      style={{ display: 'contents' }}
      suppressHydrationWarning={suppressHydrationWarning}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}