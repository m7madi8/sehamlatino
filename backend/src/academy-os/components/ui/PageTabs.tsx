import Link from 'next/link'

export type PageTab = { id: string; href: string; label: string }

type Props = {
  label: string
  tabs: PageTab[]
  value: string
}

/** URL tabs so merged workspaces stay shareable and server-rendered. */
export function PageTabs({ label, tabs, value }: Props) {
  return (
    <div className="os-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => {
        const selected = tab.id === value
        return (
          <Link
            key={tab.id}
            href={tab.href}
            prefetch
            role="tab"
            className="os-tab"
            aria-selected={selected}
          >
            {tab.label}
          </Link>
        )
      })}
    </div>
  )
}
