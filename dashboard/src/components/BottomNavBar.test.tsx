import { render, screen, within } from '@testing-library/react'
import { Tabs } from '@heroui/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { stubMatchMedia, type MatchMediaStub } from '@/test/matchMedia'
import { BottomNavBar, type NavItem } from './BottomNavBar'

// HeroUI's Tabs read window.matchMedia (absent in jsdom).
let viewport: MatchMediaStub

beforeEach(() => {
  viewport = stubMatchMedia(1024)
})

const items: NavItem[] = [
  { id: 'tanks', label: 'Tanks', icon: <span data-testid="icon-tanks" /> },
  { id: 'power', label: 'Power', icon: <span data-testid="icon-power" /> },
  { id: 'settings', label: 'Settings', icon: <span data-testid="icon-settings" /> },
]

function renderBar({
  isMobile = false,
  hidden = false,
  selectedKey = 'tanks',
}: {
  isMobile?: boolean
  hidden?: boolean
  selectedKey?: string
} = {}) {
  return render(
    <Tabs selectedKey={selectedKey} onSelectionChange={() => {}} orientation="horizontal">
      <BottomNavBar items={items} isMobile={isMobile} hidden={hidden} />
      <Tabs.Panel id="tanks">Tanks panel</Tabs.Panel>
      <Tabs.Panel id="power">Power panel</Tabs.Panel>
      <Tabs.Panel id="settings">Settings panel</Tabs.Panel>
    </Tabs>,
  )
}

afterEach(() => {
  vi.restoreAllMocks()
  viewport.restore()
})

describe.each([
  { name: 'kiosk', isMobile: false },
  { name: 'phone', isMobile: true },
])('BottomNavBar ($name)', ({ isMobile }) => {
  it('labels each tab for accessibility', () => {
    renderBar({ isMobile })
    for (const item of items) {
      expect(screen.getByRole('tab', { name: item.label })).toBe(
        screen.getByTestId(`nav-${item.id}`),
      )
    }
  })

  it('marks only the selected tab as selected', () => {
    renderBar({ isMobile, selectedKey: 'power' })
    expect(screen.getByTestId('nav-power')).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByTestId('nav-tanks')).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByTestId('nav-settings')).toHaveAttribute('aria-selected', 'false')
  })

  it('renders exactly one tablist', () => {
    renderBar({ isMobile })
    expect(screen.getAllByRole('tablist')).toHaveLength(1)
  })

  it('shows each label under its icon, as the Android app does', () => {
    renderBar({ isMobile })
    for (const item of items) {
      const tab = screen.getByTestId(`nav-${item.id}`)
      expect(within(tab).getByText(item.label)).toBeInTheDocument()
      expect(within(tab).getByTestId(`icon-${item.id}`)).toBeInTheDocument()
    }
  })

  it('puts the selected wash behind the icon only, not the label', () => {
    renderBar({ isMobile, selectedKey: 'power' })
    const tab = screen.getByTestId('nav-power')
    const indicator = tab.querySelector('[data-slot="tabs-indicator"]')
    expect(indicator).not.toBeNull()
    expect(indicator?.parentElement).toContainElement(screen.getByTestId('icon-power'))
    expect(indicator?.parentElement).not.toContainElement(within(tab).getByText('Power'))
  })

  it('puts the tablist in a navigation landmark that precedes the panel', () => {
    renderBar({ isMobile })
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    expect(nav).toContainElement(screen.getByRole('tablist'))
    expect(
      nav.compareDocumentPosition(screen.getByRole('tabpanel')) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
  })

  it('does not warn about a tab panel rendered before the tab list', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    renderBar({ isMobile })
    const messages = [...warn.mock.calls, ...error.mock.calls].map((args) => args.join(' '))
    expect(messages.filter((m) => /tab panel|tab id/i.test(m))).toEqual([])
  })

  it('renders no brand: the app header carries it', () => {
    renderBar({ isMobile })
    expect(screen.queryByRole('img', { name: 'Renewvan' })).not.toBeInTheDocument()
  })
})

describe('BottomNavBar', () => {
  it('shows the short name where an item has one, keeping the full one as the accessible name', () => {
    render(
      <Tabs selectedKey="temperature" onSelectionChange={() => {}} orientation="horizontal">
        <BottomNavBar
          items={[{ id: 'temperature', label: 'Temperature', short: 'Temp', icon: <span /> }]}
          isMobile
        />
        <Tabs.Panel id="temperature">Temperature panel</Tabs.Panel>
      </Tabs>,
    )
    const tab = screen.getByRole('tab', { name: 'Temperature' })
    expect(within(tab).getByText('Temp')).toBeInTheDocument()
  })

  it('slides the kiosk bar away and takes it out of the tab order while hidden', () => {
    renderBar({ hidden: true })
    const nav = screen.getByRole('navigation', { name: 'Primary', hidden: true })
    expect(nav).toHaveAttribute('data-state', 'hidden')
    expect(nav).toHaveAttribute('inert')
  })

  it('keeps the phone bar in the layout, below the panes, and never hides it', () => {
    renderBar({ isMobile: true, hidden: true })
    const nav = screen.getByRole('navigation', { name: 'Primary' })
    expect(nav).not.toHaveAttribute('data-state')
    expect(nav).toHaveClass('order-last')
  })
})
