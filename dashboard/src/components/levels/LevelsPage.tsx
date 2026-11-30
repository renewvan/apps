import type { ReactNode } from 'react'
import { Tabs } from '@heroui/react'
import { isLevelsPage, LEVELS_PAGES, type LevelsPageId } from './levelsPages'

export interface LevelsPageProps {
  /** The sub-page showing: the app's own page (`?page=tanks` or `?page=temperature`). */
  page: LevelsPageId
  onPageChange: (page: LevelsPageId) => void
  /** Each sub-page's content: the Tanks and Temperature pages, drawn as the kiosk draws them. */
  children: Record<LevelsPageId, ReactNode>
}

/**
 * The Phone layout's Levels tab, as the mobile app's: Tanks and Temperature as sub-tabs (HeroUI's
 * segmented tabs) over one page. The sub-page is not a state of its own: it is the app's page, so
 * a deep link, Back and the kiosk's own Tanks and Temperature tabs all agree with it.
 */
export function LevelsPage({ page, onPageChange, children }: LevelsPageProps) {
  return (
    <Tabs
      selectedKey={page}
      onSelectionChange={(key) => {
        const next = String(key)
        if (isLevelsPage(next)) onPageChange(next)
      }}
      className="flex min-h-0 flex-1 flex-col gap-0!"
      data-testid="pane-levels"
    >
      <div className="shrink-0 px-4 pt-3">
        <Tabs.ListContainer>
          <Tabs.List aria-label="Levels" className="w-full">
            {LEVELS_PAGES.map(({ id, label }) => (
              <Tabs.Tab key={id} id={id} className="h-11! flex-1">
                {label}
                <Tabs.Indicator />
              </Tabs.Tab>
            ))}
          </Tabs.List>
        </Tabs.ListContainer>
      </div>
      {LEVELS_PAGES.map(({ id }) => (
        <Tabs.Panel key={id} id={id} className="m-0! flex min-h-0 flex-1 flex-col p-0!">
          {children[id]}
        </Tabs.Panel>
      ))}
    </Tabs>
  )
}
