import type { ReactNode } from 'react'
import { Tabs } from '@heroui/react'
import { cn } from '@/lib/utils'

export interface NavItem {
  id: string
  label: string
  /** A shorter name for the bar's visible label, where `label` would not fit a phone. */
  short?: string
  icon: ReactNode
}

/**
 * The bottom bar's tabs, the phone's and the kiosk's alike, drawn as the Android app's (Material 3
 * navigation bar): each tab is its icon above its label, and the selected one has an accent wash
 * behind the icon only, not the whole tab. The wash is HeroUI's sliding `Tabs.Indicator`, placed
 * inside the icon's box so it takes that box's size, with HeroUI's tab radius (`rounded-3xl`)
 * rather than Material's pill. The visible label is the item's `short` name where it has one; the
 * tab's accessible name is always the full `label`.
 */
export function NavBarList({ items }: { items: NavItem[] }) {
  return (
    <Tabs.List aria-label="Navigation" className="w-full flex-1 bg-transparent! p-0!">
      {items.map((item) => (
        <Tabs.Tab
          key={item.id}
          id={item.id}
          aria-label={item.label}
          data-testid={`nav-${item.id}`}
          className="text-muted data-[selected=true]:text-accent h-14! min-w-0 flex-1 flex-col! justify-center! gap-1 rounded-none! px-0!"
        >
          <span className="relative flex h-8 w-14 max-w-full shrink-0 items-center justify-center">
            <Tabs.Indicator className="bg-accent/15! rounded-3xl! shadow-none!" />
            <span className="relative">{item.icon}</span>
          </span>
          <span className="max-w-full truncate px-1 text-xs leading-none font-medium">
            {item.short ?? item.label}
          </span>
        </Tabs.Tab>
      ))}
    </Tabs.List>
  )
}

export interface BottomNavBarProps {
  items: NavItem[]
  /**
   * The Phone layout's bar: it stays in the layout and never hides. Otherwise the Kiosk layout's
   * auto-hiding overlay.
   */
  isMobile?: boolean
  /**
   * Kiosk: slid away, driven by the caller from `useAutoHide` (see `useShellLayout`). Phone: not
   * shown at all, under a page pushed over the tabs (Settings, Alerts, Map), as in the mobile app.
   */
  hidden?: boolean
}

/**
 * The app's primary navigation, always a bottom bar: ONE HeroUI `Tabs.List` (the caller owns the
 * `Tabs` root and the panels). The `<nav>` MUST precede the panels in the DOM (React Aria warns
 * when a tab panel is rendered before its tab list).
 *
 * Kiosk: absolutely positioned, translucent and blurred, so it never pushes the panes. Controlled:
 * `App` owns the auto-hide state and runs `useAutoHide` once. It must not live in here: React Aria
 * renders everything inside `Tabs` a second time, hidden, to build its collection, so a hook in
 * this component would run twice and the hidden copy would keep hiding a pinned bar. The bar slides
 * away when `hidden` and a touch anywhere brings it back. While it is up the parent publishes a
 * bottom inset (`--navbar-inset-bottom`) that a page may pad itself by, and drops it to 0 as the
 * bar slides away.
 *
 * Phone: a static bar on the surface background; `order-last` moves it visually below the panels
 * inside a flex-column parent. Hidden with CSS, not unmounted, so the `Tabs` root keeps its list.
 */
export function BottomNavBar({ items, isMobile = false, hidden = false }: BottomNavBarProps) {
  if (isMobile) {
    return (
      <nav
        aria-label="Primary"
        className={cn(
          'border-border bg-surface order-last flex shrink-0 border-t pb-[env(safe-area-inset-bottom)]',
          hidden && 'hidden',
        )}
      >
        <NavBarList items={items} />
      </nav>
    )
  }

  return (
    <nav
      aria-label="Primary"
      data-state={hidden ? 'hidden' : 'visible'}
      // `inert` while hidden keeps the off-screen tabs out of the tab order and AT.
      inert={hidden}
      className={cn(
        'border-border bg-surface/70 absolute inset-x-0 bottom-0 z-40 flex items-stretch border-t pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgb(0_0_0/0.18)] backdrop-blur-md transition-transform duration-300 motion-reduce:transition-none',
        hidden && 'translate-y-full',
      )}
    >
      <NavBarList items={items} />
    </nav>
  )
}
