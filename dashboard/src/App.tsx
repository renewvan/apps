import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Video,
  Droplet,
  Gauge,
  Heater,
  House,
  Map,
  Settings,
  Thermometer,
  ToggleLeft,
  Zap,
} from 'lucide-react'
import { Button, Tabs } from '@heroui/react'
import lockupLight from '@renewvan/brand/svg/renewvan-lockup-light.svg'
import lockupDark from '@renewvan/brand/svg/renewvan-lockup-dark.svg'
import { cn } from '@/lib/utils'
import { Clock } from '@/components/Clock'
import { BackButton } from '@/components/BackButton'
import { LogoLink } from '@/components/LogoLink'
import { DisplaySleepButton } from '@/components/DisplaySleepButton'
import { AlertsButton } from '@/components/AlertsButton'
import { devFlagOn } from '@/lib/devFlags'
import { useLocalHeater } from '@/hooks/useLocalHeater'
import { DemoBadge } from '@/components/DemoBadge'
import { UplinkStatusButton } from '@/components/UplinkStatusButton'
import { PageErrorBoundary } from '@/components/PageErrorBoundary'
import { StubPane } from '@/components/StubPane'
import { AlertsPage } from '@/components/alerts/AlertsPage'
import { SettingsPage } from '@/components/settings/SettingsPage'
import type { SettingsSubView } from '@/components/settings/views'
import { TanksPage } from '@/components/tanks/TanksPage'
import { TemperaturePage } from '@/components/temperature/TemperaturePage'
import { RelaysPage } from '@/components/relays/RelaysPage'
import { LevelsPage } from '@/components/levels/LevelsPage'
import { isLevelsPage } from '@/components/levels/levelsPages'
import { HeaterPage, type HeaterPageProps } from '@/components/heater/HeaterPage'
import { StartPage } from '@/components/start/StartPage'
import { PowerPage } from '@/components/power/PowerPage'
import { CamerasPage } from '@/components/cameras/CamerasPage'
import { useAlertToasts } from '@/hooks/useAlertToasts'
import { useAlertHistory } from '@/hooks/useAlertHistory'
import { EntityIconsContext } from '@/hooks/useEntityIcon'
import { instanceKey } from '@renewvan/core/drivers'
import { useIsMobile } from '@/hooks/use-media-query'
import { useUnseenAlertCount } from '@/hooks/useUnseenAlertCount'
import { useRenewvanBus } from '@/hooks/useRenewvanBus'
import { LiveVanContext, useLiveVanOf } from '@/hooks/useLiveVan'
import { RawBusContext, useRawBusValue } from '@/hooks/useRawBus'
import { CommandsContext } from '@/hooks/useCommands'
import type { Trust } from '@renewvan/core/van'
import { useStableCallback } from '@/hooks/useStable'
import { useHeaderHeightVar, useShellLayout } from '@/hooks/useShellLayout'
import { BottomNavBar, type NavItem } from '@/components/BottomNavBar'
import { useMapTheme } from '@/hooks/useMapTheme'
import { resolveMapTheme } from '@renewvan/core/map'
import { useResolvedTheme, useTheme } from '@/hooks/useTheme'
import { useHiddenTemperatures } from '@/hooks/useHiddenTemperatures'
import { useAlertsEnabled } from '@/hooks/useAlertsEnabled'
import { useStartPowerSources } from '@/hooks/useStartPowerSources'
import { useStartLayout } from '@/hooks/useStartLayout'
import { useStartView } from '@/hooks/useStartView'
import { useStartTiles } from '@/hooks/useStartTiles'
import { usePowerLayout } from '@/hooks/usePowerLayout'
import { useShareLocalVanDetails } from '@/hooks/useShareLocalVanDetails'
import { useUrlPage } from '@/hooks/useUrlPage'
import { useHubAddress } from '@/hooks/useHubAddress'
import { ShellHeaderContext } from '@/components/settings/ShellHeaderContext'

// MapLibre is most of the bundle and only the Map page uses it, so that page loads on first visit
// instead of with every other page. `MapPage` is a named export, which `lazy` needs as a default.
const MapPage = lazy(() => import('@/components/map/MapPage').then((m) => ({ default: m.MapPage })))

/** What the Map pane shows for the moment its chunk loads: a quiet pane until the map itself can draw. */
function MapLoading() {
  return (
    <section
      data-testid="pane-map-loading"
      aria-busy="true"
      className="flex min-h-0 flex-1 items-center justify-center"
    >
      <span className="text-muted text-sm">Loading map…</span>
    </section>
  )
}

/** The dev-only local heater: always reachable, never in Demo mode (hub ADR 0021 is the real one's). */
const LOCAL_HEATER_TRUST: Trust = { driverOnline: true, demo: false, controllable: true }

const NAV_ITEMS: NavItem[] = [
  { id: 'start', label: 'Home', icon: <Gauge className="size-5" /> },
  { id: 'energy', label: 'Energy', icon: <Zap className="size-5" /> },
  { id: 'tanks', label: 'Tanks', icon: <Droplet className="size-5" /> },
  {
    id: 'temperature',
    label: 'Temperature',
    short: 'Temp',
    icon: <Thermometer className="size-5" />,
  },
  { id: 'map', label: 'Map', icon: <Map className="size-5" /> },
  { id: 'cameras', label: 'Cameras', icon: <Video className="size-5" /> },
  { id: 'switches', label: 'Controls', icon: <ToggleLeft className="size-5" /> },
  { id: 'heater', label: 'Climate', icon: <Heater className="size-5" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="size-5" /> },
]

// The Phone layout's bottom bar, grouped as the mobile app's tabs: Home, Energy, Controls, Levels
// (Tanks and Temperature as sub-tabs) and Climate. Each tab is the kiosk page it shows, under the
// mobile app's name; Levels is the only one that is not a page of its own (it shows `tanks` or
// `temperature`). Settings, Alerts, Map and Cameras are no tab here: see `PHONE_PUSHED_PAGES`.
const LEVELS_TAB = 'levels'
const PHONE_NAV_ITEMS: NavItem[] = [
  { id: 'start', label: 'Home', icon: <House className="size-5" /> },
  { id: 'energy', label: 'Energy', icon: <Zap className="size-5" /> },
  { id: 'switches', label: 'Controls', icon: <ToggleLeft className="size-5" /> },
  { id: LEVELS_TAB, label: 'Levels', icon: <Droplet className="size-5" /> },
  { id: 'heater', label: 'Climate', icon: <Heater className="size-5" /> },
]

/**
 * The phone's pages pushed over the tabs, as the mobile app's stack screens: no bottom bar, and a
 * navigation bar (back, title) in place of the header. Settings and Alerts open from the header's
 * gear and bell and go back to the tab they came from; the Map and Cameras open from Settings and
 * go back there.
 */
const PHONE_PUSHED_PAGES = ['settings', 'alerts', 'map', 'cameras']
/** The pushed pages Settings opens, with their titles. */
const PHONE_SETTINGS_PAGES: Record<string, string> = { map: 'Map', cameras: 'Cameras' }

/** The phone's panes: Tanks and Temperature share the Levels pane; every other page has its own. */
const PHONE_PANES: NavItem[] = [
  ...NAV_ITEMS.filter((item) => !isLevelsPage(item.id)),
  { id: LEVELS_TAB, label: 'Levels', icon: <Droplet className="size-5" /> },
]

// Reachable via the header's `AlertsButton` + `?page=alerts` deep link
// only — deliberately excluded from `NAV_ITEMS`/`Sidebar` per explicit
// request, so `useUrlPage` needs its own superset of valid ids.
const PAGE_IDS = [...NAV_ITEMS.map((item) => item.id), 'alerts']
/** Pages renamed since a link to them may have been saved (the kiosk's URL, a bookmark). */
const PAGE_ALIASES = { power: 'energy' }

function App() {
  const bus = useRenewvanBus()
  const { status, kiosk, tailscale, hubStatus, entityIcons, demoMode, commands } = bus
  const { setDemoMode, setKioskDisplayPower } = commands
  // The van every page draws, built once per bus change.
  const busVan = useLiveVanOf(bus)
  const rawBus = useRawBusValue(bus)
  // The browser-local preferences the shell and the pages draw from; Settings calls the same hooks,
  // which read one stored value per key, so the two can never disagree.
  const [theme] = useTheme()
  const [mapTheme] = useMapTheme()
  const [hiddenTemperatures] = useHiddenTemperatures()
  const [alertsEnabled] = useAlertsEnabled()
  const [startPowerSources] = useStartPowerSources()
  const [startLayout] = useStartLayout()
  const [startView] = useStartView()
  const [startTiles] = useStartTiles()
  const [powerLayout] = usePowerLayout()
  // `theme` is the choice, which may be System; the logo and the map need the look drawn.
  const resolvedTheme = useResolvedTheme(theme)
  const alertHistory = useAlertHistory()
  const hub = useHubAddress(hubStatus)
  // `?flag.demo=1` (dev builds) turns Demo mode on once, as soon as the bus is connected.
  const demoFlagApplied = useRef(false)
  useEffect(() => {
    if (status !== 'connected' || demoFlagApplied.current) return
    demoFlagApplied.current = true
    if (devFlagOn('demo')) setDemoMode(true)
  }, [status, setDemoMode])
  // Dev builds only: `?flag.heater-dev=1` swaps the Heater page's heater for a local one that needs
  // neither the hub nor Demo mode (Demo's heater is read-only, hub ADR 0021).
  const localHeaterOn = devFlagOn('heater-dev')
  const localHeater = useLocalHeater(localHeaterOn)
  // With the local heater on, the Live van's heater slice is that heater's: the Heater page and the
  // Start page's Heater widget read it like any other.
  const liveVan = useMemo(
    () =>
      localHeaterOn
        ? { ...busVan, heaters: localHeater.heaters, heaterTrust: LOCAL_HEATER_TRUST }
        : busVan,
    [busVan, localHeaterOn, localHeater.heaters],
  )
  useAlertToasts({ van: busVan, status, tailscale, enabled: alertsEnabled })
  // The details this browser kept before the hub shared them go to the hub once (hub ADR 0036).
  useShareLocalVanDetails(bus.vanDetails, commands.setVanDetail)
  const vanColor = busVan.vanDetails.color
  const [activePage, setActivePage] = useUrlPage(PAGE_IDS, 'start', PAGE_ALIASES)
  // A view (and the tank it shows) belongs to the Settings page: any other page change leaves
  // both behind (one entry).
  const goToPage = (id: string) =>
    setActivePage(id, {
      view: null,
      tank: null,
      widget: null,
      instance: null,
      driver: null,
      camera: null,
    })
  // One history entry for page and view together, so Back returns to the previous page.
  const openSettings = (view: SettingsSubView) =>
    setActivePage('settings', { view, tank: null, widget: null, instance: null, driver: null })
  // The tank's Configure button: Settings › Drivers › Tanks › <tank>, page, view and tank in one entry.
  const openTankSettings = (tankId: string) =>
    setActivePage('settings', { view: 'tank', tank: tankId, instance: null, driver: null })
  // A power-flow source's tap: Settings › Devices › <type> › <device>, page, view and instance in one entry.
  const openInstanceSettings = (key: string) =>
    setActivePage('settings', {
      view: 'instance',
      instance: key,
      tank: null,
      widget: null,
      driver: null,
    })
  const unseenAlertCount = useUnseenAlertCount(activePage)
  const isMobile = useIsMobile()
  // On a phone, Tanks and Temperature show in the Levels tab; the URL keeps the page itself.
  const shownPage = isMobile && isLevelsPage(activePage) ? LEVELS_TAB : activePage
  // The tab a pushed page goes back to on a phone: the last page shown that is not one itself.
  const [tabPage, setTabPage] = useState('start')
  if (!PHONE_PUSHED_PAGES.includes(activePage) && tabPage !== activePage) setTabPage(activePage)
  const tabLabel =
    PHONE_NAV_ITEMS.find((item) => item.id === (isLevelsPage(tabPage) ? LEVELS_TAB : tabPage))
      ?.label ?? 'Home'
  const pushedPage = isMobile && PHONE_PUSHED_PAGES.includes(activePage) ? activePage : null
  // The Levels tab opens Tanks, as the mobile app's does.
  const selectTab = (id: string) => goToPage(id === LEVELS_TAB ? 'tanks' : id)
  // Derived at render and never written: the stored kiosk choice survives a phone visit.
  const { navPinned, setNavPinned, navHidden, insetMotion, panelClass, navbarInsetStyle } =
    useShellLayout(isMobile)
  // A page (the Settings subpage) can ask the shell to hide its header, because it shows its own
  // navigation bar in that place.
  const [headerHidden, setHeaderHidden] = useState(false)
  const headerRef = useHeaderHeightVar()

  // The Heater page and the Start page's Heater widget share one heater and one set of commands.
  const heaterProps: HeaterPageProps = {
    commands: localHeaterOn ? localHeater.commands : commands,
    localTimer: localHeaterOn
      ? {
          kind: localHeater.timerKind,
          minutes: localHeater.timerMinutes,
          endsAt: localHeater.endsAt,
          onChange: localHeater.setTimerMinutes,
          onKindChange: localHeater.setTimerKind,
        }
      : undefined,
  }

  // The Settings nav bar's bell: stable, so the memoised Settings page keeps still. `goToPage`
  // closes over `setActivePage`, recreated each render.
  const openAlerts = useStableCallback(() => goToPage('alerts'))
  // Dev only: the kiosk navbar's pin, set from Settings › Display.
  const devNavPin = import.meta.env.DEV && !isMobile
  // Phone only: Settings' way back to the tab it was opened from, and to the Map. Stable, so the
  // memoised Settings page keeps still.
  const leaveSettings = useStableCallback(() => goToPage(tabPage))
  const openMap = useStableCallback(() => goToPage('map'))
  const openCameras = useStableCallback(() => goToPage('cameras'))
  // A camera's device page's Live view row: that camera, open on the Cameras page.
  const openCamera = useStableCallback((id: string) =>
    setActivePage('cameras', { view: null, driver: null, camera: id }),
  )
  const settingsExit = useMemo(
    () => (isMobile ? { label: tabLabel, onExit: leaveSettings } : undefined),
    [isMobile, tabLabel, leaveSettings],
  )

  const demoBadge = demoMode && <DemoBadge onPress={() => setDemoMode(false)} />

  const uplinkProps = {
    tailscale,
    busStatus: status,
    hub,
    onOpenSettings: () => openSettings('connectivity'),
  }

  // The kiosk header: a row of icon buttons.
  const headerControls = (
    <>
      {demoBadge}
      <UplinkStatusButton {...uplinkProps} />
      <AlertsButton
        onClick={() => goToPage('alerts')}
        count={unseenAlertCount}
        active={activePage === 'alerts'}
      />
    </>
  )

  const logo = resolvedTheme === 'dark' ? lockupDark : lockupLight

  // The Map runs under its header, so there the header floats over it: out of the layout, with no
  // surface or border, only a soft scrim fading out below it so the logo and icons stay readable on
  // any tile. Everywhere else it is a bar above the page.
  const floatingHeader = activePage === 'map' && !headerHidden

  // The phone header, as the mobile app's: on a tab, the logo on the left and the Demo badge, the
  // Alerts bell and Settings on the right; on a pushed page, its back button and title instead.
  const phoneHeader =
    pushedPage === null ? (
      <>
        <LogoLink src={logo} onNavigate={() => goToPage('start')} />
        <div className="flex items-center gap-1.5">
          {demoBadge}
          <AlertsButton
            onClick={() => goToPage('alerts')}
            count={unseenAlertCount}
            active={false}
          />
          <Button
            isIconOnly
            variant="ghost"
            aria-label="Settings"
            data-testid="settings-button"
            onPress={() => goToPage('settings')}
          >
            <Settings aria-hidden="true" className="size-5" />
          </Button>
        </div>
      </>
    ) : (
      <>
        <BackButton
          // The Map and Cameras are opened from Settings; Settings and Alerts from a tab.
          label={pushedPage in PHONE_SETTINGS_PAGES ? 'Settings' : tabLabel}
          onPress={() => goToPage(pushedPage in PHONE_SETTINGS_PAGES ? 'settings' : tabPage)}
          className={cn(floatingHeader && 'text-white!')}
        />
        <h1 className={cn('truncate px-2 text-lg font-semibold', floatingHeader && 'text-white')}>
          {PHONE_SETTINGS_PAGES[pushedPage] ?? (pushedPage === 'alerts' ? 'Alerts' : 'Settings')}
        </h1>
        <div className="flex items-center justify-end gap-1.5">{demoBadge}</div>
      </>
    )

  const header = (
    <header
      ref={headerRef}
      className={cn(
        isMobile && pushedPage === null
          ? 'flex items-center justify-between px-4 py-2'
          : 'grid grid-cols-[1fr_auto_1fr] items-center px-4 py-2',
        floatingHeader
          ? 'pointer-events-none absolute inset-x-0 top-0 z-20 bg-linear-to-b from-black/50 to-transparent [&>*]:pointer-events-auto'
          : 'shrink-0',
        insetMotion,
        isMobile && !floatingHeader && 'bg-surface border-border border-b',
        headerHidden && 'hidden',
      )}
    >
      {isMobile ? (
        phoneHeader
      ) : (
        <>
          <LogoLink
            src={logo}
            className="justify-self-start"
            onNavigate={() => goToPage('start')}
          />
          <Clock />
          <div className="flex items-center justify-end gap-1.5">
            {headerControls}
            <DisplaySleepButton displayPower={kiosk.power} onSetPower={setKioskDisplayPower} />
          </div>
        </>
      )}
    </header>
  )

  // One page per nav item; one that is not built yet shows a stub.
  const renderPage = (item: NavItem): ReactNode => {
    switch (item.id) {
      case 'start':
        return (
          <StartPage
            powerSources={startPowerSources}
            powerLayout={powerLayout}
            layout={startLayout}
            view={startView}
            tiles={startTiles}
            isDark={resolvedTheme === 'dark'}
            mapIsDark={resolveMapTheme(mapTheme, resolvedTheme === 'dark') === 'dark'}
            vanColor={vanColor}
            onConfigureTank={openTankSettings}
            onOpenInstance={openInstanceSettings}
            heater={heaterProps}
          />
        )
      case 'energy':
        return <PowerPage layout={powerLayout} onOpenInstance={openInstanceSettings} />
      case 'tanks':
        return <TanksPage onConfigure={openTankSettings} />
      case 'temperature':
        return (
          <TemperaturePage
            hidden={hiddenTemperatures}
            onOpenTemperature={(id) => openInstanceSettings(instanceKey('temperature', id))}
            onOpenHeater={() => openSettings('heater')}
          />
        )
      case 'map':
        // MapLibre is most of the bundle and only this page needs it, so it loads on first visit.
        return (
          <Suspense fallback={<MapLoading />}>
            <MapPage
              isDark={resolveMapTheme(mapTheme, resolvedTheme === 'dark') === 'dark'}
              vanColor={vanColor}
            />
          </Suspense>
        )
      case 'cameras':
        return <CamerasPage />
      case 'switches':
        return (
          <RelaysPage onSetRelay={commands.setRelay} onStartWinterMode={commands.startWinterMode} />
        )
      case 'heater':
        return <HeaterPage {...heaterProps} />
      case LEVELS_TAB: {
        const tanks = NAV_ITEMS.find((nav) => nav.id === 'tanks')
        const temperature = NAV_ITEMS.find((nav) => nav.id === 'temperature')
        return (
          <LevelsPage
            page={isLevelsPage(activePage) ? activePage : 'tanks'}
            onPageChange={goToPage}
          >
            {{
              tanks: tanks && renderPage(tanks),
              temperature: temperature && renderPage(temperature),
            }}
          </LevelsPage>
        )
      }
      case 'settings':
        return (
          <SettingsPage
            unseenAlertCount={unseenAlertCount}
            onOpenAlerts={openAlerts}
            navPinned={devNavPin ? navPinned : undefined}
            onNavPinnedChange={devNavPin ? setNavPinned : undefined}
            exit={settingsExit}
            onOpenMap={isMobile ? openMap : undefined}
            onOpenCameras={isMobile ? openCameras : undefined}
            onOpenCamera={openCamera}
          />
        )
      default:
        return <StubPane id={item.id} title={item.label} icon={item.icon} />
    }
  }

  const panels = (
    <>
      {(isMobile ? PHONE_PANES : NAV_ITEMS).map((item) => (
        <Tabs.Panel key={item.id} id={item.id} className={panelClass}>
          <PageErrorBoundary name={item.id}>{renderPage(item)}</PageErrorBoundary>
        </Tabs.Panel>
      ))}
      <Tabs.Panel id="alerts" className={panelClass}>
        <PageErrorBoundary name="alerts">
          <AlertsPage
            entries={alertHistory.entries}
            onRemove={alertHistory.remove}
            onRemoveMany={alertHistory.removeMany}
          />
        </PageErrorBoundary>
      </Tabs.Panel>
    </>
  )

  return (
    <RawBusContext.Provider value={rawBus}>
      <CommandsContext.Provider value={commands}>
        <LiveVanContext.Provider value={liveVan}>
          <EntityIconsContext.Provider value={entityIcons}>
            <ShellHeaderContext.Provider value={setHeaderHidden}>
              <div className="bg-background text-foreground flex h-svh flex-col overflow-hidden">
                {/* One `Tabs` root holds the nav, the header and the panes. The nav, always a bottom
          bar, precedes the panes in the DOM (React Aria warns when a tab panel renders before
          its tab list). On the kiosk it is an absolutely positioned, translucent, auto-hiding
          overlay that never pushes the panes; the root publishes how much of their bottom edge
          it covers (`navbarInsetStyle`) and any page that must not run under it pads itself by
          that. Phone: a static bar, moved below the panes by its `order-last`. Keyed by layout:
          HeroUI's sliding indicator measures its tab once and does not re-measure when the list
          swaps between the two bars under the same root. */}
                <Tabs
                  key={isMobile ? 'phone' : 'kiosk'}
                  selectedKey={shownPage}
                  onSelectionChange={(key) => selectTab(String(key))}
                  orientation="horizontal"
                  style={navbarInsetStyle}
                  className={cn('min-h-0 flex-1 gap-0!', !isMobile && 'relative overflow-hidden')}
                >
                  <BottomNavBar
                    items={isMobile ? PHONE_NAV_ITEMS : NAV_ITEMS}
                    isMobile={isMobile}
                    hidden={isMobile ? pushedPage !== null : navHidden}
                  />
                  <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
                    {header}
                    {panels}
                  </div>
                </Tabs>
              </div>
            </ShellHeaderContext.Provider>
          </EntityIconsContext.Provider>
        </LiveVanContext.Provider>
      </CommandsContext.Provider>
    </RawBusContext.Provider>
  )
}

export default App
