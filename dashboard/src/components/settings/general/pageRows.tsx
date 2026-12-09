import type { ReactNode } from 'react'
import { Gauge, House, Map as MapIcon, SlidersHorizontal, Zap } from 'lucide-react'
import type { SettingsSubView } from '../views'

/**
 * The page each Preferences row edits, under its name in the layout: the mobile app's tab on a
 * phone. On a phone the Home row opens Widgets, as the mobile app's does: a phone always shows the
 * Start page as its widget stack, so the Start view's choices are the kiosk's alone.
 */
export const PAGE_ROWS: {
  view: SettingsSubView
  /** The view the row opens on a phone, where it differs. */
  phoneView?: SettingsSubView
  kiosk: string
  phone: string
  icon: ReactNode
}[] = [
  { view: 'start-page', phoneView: 'widgets', kiosk: 'Start page', phone: 'Home', icon: <House /> },
  { view: 'power-page', kiosk: 'Power page', phone: 'Energy', icon: <Zap /> },
  { view: 'relays-page', kiosk: 'Relays page', phone: 'Controls', icon: <SlidersHorizontal /> },
  { view: 'temperature-page', kiosk: 'Temperature page', phone: 'Levels', icon: <Gauge /> },
  { view: 'map-page', kiosk: 'Map page', phone: 'Map', icon: <MapIcon /> },
]

/** A Preferences page's title in the open layout (`PAGE_ROWS`); undefined for any other view. */
export function pageTitle(view: SettingsSubView, isMobile: boolean): string | undefined {
  const row = PAGE_ROWS.find(
    (page) => (isMobile ? (page.phoneView ?? page.view) : page.view) === view,
  )
  return row === undefined ? undefined : isMobile ? row.phone : row.kiosk
}
