/** Renders literal marketing HTML siblings without an extra layout box. */
export function StudioMarketingHtmlFragment({ html }: { html: string }) {
  return (
    <div
      className="studio-marketing-html-fragment"
      style={{ display: 'contents' }}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  )
}