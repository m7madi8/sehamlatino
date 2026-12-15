/** Sets body.className before paint (legacy page-* CSS hooks). */
export function StudioBodyClass({ className }: { className: string }) {
  return (
    <script
      dangerouslySetInnerHTML={{
        __html: `document.body.className=${JSON.stringify(className)};`,
      }}
    />
  )
}