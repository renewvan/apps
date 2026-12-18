import { memo, useCallback, type ReactNode } from 'react'
import { ScrollShadow } from '@heroui/react'
import {
  Bell,
  Cctv,
  Info,
  Map as MapIcon,
  Video,
  Monitor,
  Settings2,
  Van,
  Wifi,
  Workflow,
} from 'lucide-react'
import { useIsMobile } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'
import { useUrlParam } from '@/hooks/useUrlParam'
import { useContentStable } from '@/hooks/useStable'
import {
  driversSummary,
  routerDriver,
  routerName,
  instanceKey,
  instanceLabel,
  parseInstanceKey,
  type EntityType,
  type InstanceType,
} from '@renewvan/core/drivers'
import { gpsSummary, sensorLabel } from '@renewvan/core/sensors'
import { isCompleteGps } from '@/types'
import { pushSearchParams } from '@/lib/urlHistory'
import { FLUID_LABELS } from '@renewvan/core/tank'
import { vanDetailValue } from '@renewvan/core/vanDetails'
import { AlertsView } from './general/preferences/AlertsView'
import { AlertsButton } from '@/components/AlertsButton'
import { DemoBadge } from '@/components/DemoBadge'
import { UplinkStatusButton } from '@/components/UplinkStatusButton'
import { DisplaySleepButton } from '@/components/DisplaySleepButton'
import { CellularView } from './connectivity/CellularView'
import { ConnectivityView } from './connectivity/ConnectivityView'
import { DashboardView } from './hub/DashboardView'
import { AppearanceView } from './general/AppearanceView'
import { pageTitle } from './general/pageRows'
import { useAlertsEnabled } from '@/hooks/useAlertsEnabled'
import { AboutView, CreditsView } from './general/system/AboutView'
import { FirmwareView } from './general/system/FirmwareView'
import { GeneralView } from './general/GeneralView'
import { Group } from './shared/Group'
import { GroupRow } from './shared/GroupRow'
import { HubView } from './connectivity/HubView'
import { DriverInfoView } from './drivers/DriverInfoView'
import { CameraView } from './drivers/CameraView'
import { DriverView } from './drivers/DriverView'
import { DriversView } from './drivers/DriversView'
import {
  PowerReadingsView,
  RingsView,
  StartPageView,
  TemperaturesView,
} from './general/preferences/StartPageView'
import { WidgetsView } from './general/preferences/WidgetsView'
import { PowerPageView } from './general/preferences/PowerPageView'
import { BatteryChoiceGroups } from '../power/BatteryChoice'
import { MapPageView } from './general/preferences/MapPageView'
import { RelayGroupView } from './general/preferences/RelayGroupView'
import { RelaysPageView } from './general/preferences/RelaysPageView'
import { TemperaturePageView } from './general/preferences/TemperaturePageView'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useRawBus } from '@/hooks/useRawBus'
import { useCommands } from '@/hooks/useCommands'
import { useHubAddress } from '@/hooks/useHubAddress'
import { useStartPowerSources } from '@/hooks/useStartPowerSources'
import { useStartLayout } from '@/hooks/useStartLayout'
import { useStartView } from '@/hooks/useStartView'
import { useStartTiles } from '@/hooks/useStartTiles'
import { usePowerLayout } from '@/hooks/usePowerLayout'
import { useShowStarter } from '@/hooks/useShowStarter'
import { useMapTheme } from '@/hooks/useMapTheme'
import { useHiddenTemperatures } from '@/hooks/useHiddenTemperatures'
import { FRIGATE_UI_PATH, useFrigateUi } from '@/hooks/useFrigateUi'
import { VanView } from './advanced/VanView'
import { TailscaleView } from './connectivity/TailscaleView'
import { TankSettingsView } from './drivers/TankSettingsView'
import { TanksView } from './drivers/TanksView'
import { useReportedTankIds } from './drivers/useReportedTankIds'
import { HeaterView } from './drivers/HeaterView'
import { RelaysView } from './drivers/RelaysView'
import { TemperatureView } from './drivers/TemperatureView'
import { GpsView } from './drivers/GpsView'
import { InstancesView } from './drivers/InstancesView'
import { InstanceView } from './drivers/InstanceView'
import { SolarHistoryView } from './drivers/SolarHistoryView'
import type { SettingsSubView, SettingsView } from './views'
import { SettingsNavBar } from './SettingsNavBar'
import { useHideShellHeader } from './ShellHeaderContext'

const VIEWS: Record<SettingsSubView, { title: string; parent: SettingsView }> = {
  drivers: { title: 'Devices', parent: 'list' },
  driver: { title: 'Driver', parent: 'drivers' },
  'driver-info': { title: 'Driver', parent: 'driver' },
  tanks: { title: 'Tanks', parent: 'drivers' },
  tank: { title: 'Tank', parent: 'tanks' },
  temperature: { title: 'Temperature', parent: 'drivers' },
  gps: { title: 'GPS', parent: 'drivers' },
  relays: { title: 'Relays', parent: 'drivers' },
  heater: { title: 'Heater', parent: 'drivers' },
  batteries: { title: 'Batteries', parent: 'drivers' },
  solar: { title: 'Solar Chargers', parent: 'drivers' },
  chargers: { title: 'Chargers', parent: 'drivers' },
  // Titled by the open instance, and its parent is its type's list: see `parentOf`.
  instance: { title: 'Device', parent: 'drivers' },
  'instance-history': { title: 'History', parent: 'instance' },
  // Titled by the camera; steps back to its Driver while one is open (`?driver=`), else Devices.
  camera: { title: 'Camera', parent: 'drivers' },
  general: { title: 'General', parent: 'list' },
  firmware: { title: 'Firmware', parent: 'general' },
  about: { title: 'About', parent: 'list' },
  credits: { title: 'Data credits', parent: 'about' },
  alerts: { title: 'Alerts', parent: 'list' },
  kiosk: { title: 'Dashboard', parent: 'list' },
  appearance: { title: 'Appearance', parent: 'general' },
  widgets: { title: 'Widgets', parent: 'start-page' },
  'start-page': { title: 'Home', parent: 'general' },
  'start-power-readings': { title: 'Power readings', parent: 'start-page' },
  'start-rings': { title: 'Centre & rings', parent: 'start-page' },
  'start-temperatures': { title: 'Temperatures', parent: 'start-page' },
  'power-page': { title: 'Energy', parent: 'general' },
  'map-page': { title: 'Map', parent: 'general' },
  'temperature-page': { title: 'Temperature', parent: 'general' },
  'relays-page': { title: 'Controls', parent: 'general' },
  'relay-group': { title: 'Group', parent: 'relays-page' },
  connectivity: { title: 'Connectivity', parent: 'list' },
  cellular: { title: 'Cellular', parent: 'connectivity' },
  hub: { title: 'Hub', parent: 'connectivity' },
  tailscale: { title: 'Tailscale', parent: 'connectivity' },
  van: { title: 'Van', parent: 'list' },
}

const SUB_VIEWS = Object.keys(VIEWS) as SettingsSubView[]

/** The list an instance page steps back to: the one for its type. */
/** The lists of a Driver's entities: opened from its page, so they step back to it. */
const ENTITY_LISTS: SettingsSubView[] = [
  'tanks',
  'temperature',
  'gps',
  'relays',
  'heater',
  'batteries',
  'solar',
  'chargers',
]

const INSTANCE_LIST: Record<InstanceType, SettingsSubView> = {
  battery: 'batteries',
  solar: 'solar',
  charger: 'chargers',
  gps: 'gps',
  temperature: 'temperature',
  relay: 'relays',
  tilt: 'drivers',
}

interface SettingsPageProps {
  /** The header bell's unseen-alert count, repeated in a subpage's nav bar. */
  unseenAlertCount: number
  /** The jump to the Alerts page, from that bell. Stable, so the memoised page keeps still. */
  onOpenAlerts: () => void
  /** Dev only: whether the Kiosk layout navbar is pinned open. Absent in the Phone layout and in a production build. */
  navPinned?: boolean
  onNavPinnedChange?: (pinned: boolean) => void
  /**
   * Phone only: Settings is a page pushed over the tabs, as in the mobile app, so the top list has
   * a navigation bar too, whose back button leaves Settings for `label`, the page it came from.
   * Absent on the kiosk, where Settings is a navbar tab under the app header.
   */
  exit?: { label: string; onExit: () => void }
  /** Phone only: the Map, which is no bottom-bar tab there, opened from the Advanced group. */
  onOpenMap?: () => void
  /** Phone only: the Cameras, which are no bottom-bar tab there, opened from the Advanced group. */
  onOpenCameras?: () => void
  /** One camera live on the Cameras page, from its device page's Live view row. */
  onOpenCamera: (id: string) => void
}

/**
 * Settings as a drill-down tree: the top list, then one group's view per level, each opened as a
 * subpage (the view replaces the page, and its navigation bar replaces the app header: a back
 * button named for the parent view, and the view's title). Each view reads what it shows where it comes from: the Live
 * van, the raw bus (Devices and the connection details), the Commands and each preference's own
 * hook. Memoised: it re-renders when one of those, or a prop, changes.
 */
export const SettingsPage = memo(function SettingsPage({
  unseenAlertCount,
  onOpenAlerts,
  navPinned,
  onNavPinnedChange,
  exit,
  onOpenMap,
  onOpenCameras,
  onOpenCamera,
}: SettingsPageProps) {
  const { drivers, relayGroups, demo: demoMode, instances, vanDetails, cameras } = useLiveVan()
  // Every probe the Start page's sides can read, a heater's external probe included.
  const probes = Object.fromEntries(instances.temperature.map(({ id, record }) => [id, record]))
  const relayGroupList = relayGroups.list
  const { state, kiosk, status: busStatus, tailscale, hubStatus } = useRawBus()
  const {
    tanks,
    batteries,
    solar,
    chargers,
    gps,
    temperatures,
    relays,
    tilt,
    cameras: cameraRecords,
  } = state
  const hub = useHubAddress(hubStatus)
  const { setKioskDisplayPower, setDemoMode, setVanDetail } = useCommands()
  const [startPowerSources, setStartPowerSources] = useStartPowerSources()
  const [startLayout, setStartLayout] = useStartLayout()
  const [startView, setStartView] = useStartView()
  const [startTiles, setStartTiles] = useStartTiles()
  const [powerLayout, setPowerLayout] = usePowerLayout()
  const [showStarter, setShowStarter] = useShowStarter()
  const [mapTheme, setMapTheme] = useMapTheme()
  const [hiddenTemperatures, setHiddenTemperatures] = useHiddenTemperatures()
  const [alertsEnabled] = useAlertsEnabled()
  const frigateUi = useFrigateUi()
  const isMobile = useIsMobile()
  // The open view lives in `?view=`; no param (or an unknown one) is the top list.
  const [viewParam, setViewParam] = useUrlParam('view', SUB_VIEWS)
  // The open tank lives in `?tank=`, valid only while it names a reported tank.
  const tankIds = useReportedTankIds()
  // `useUrlParam` needs a stable list: keep the array while the set of tanks is unchanged.
  const validTankIds = useContentStable(tankIds)
  const [tankParam] = useUrlParam('tank', validTankIds)
  // The open Driver lives in `?driver=`, valid only while it names a reported Driver or a fallback row.
  const validDriverKeys = useContentStable(drivers.map((row) => row.key))
  const [driverParam] = useUrlParam('driver', validDriverKeys)
  const driverRow = drivers.find((row) => row.key === driverParam)
  // The open instance lives in `?instance=`, valid only while it names a battery, solar controller
  // or charger on the bus.
  const instanceKeys = [
    ...Object.keys(batteries).map((id) => instanceKey('battery', id)),
    ...Object.keys(solar).map((id) => instanceKey('solar', id)),
    ...Object.keys(chargers).map((id) => instanceKey('charger', id)),
    ...Object.keys(gps).map((id) => instanceKey('gps', id)),
    ...Object.keys(temperatures).map((id) => instanceKey('temperature', id)),
    ...Object.keys(relays).map((id) => instanceKey('relay', id)),
    ...Object.keys(tilt).map((id) => instanceKey('tilt', id)),
  ]
  const validInstanceKeys = useContentStable(instanceKeys)
  const [instanceParam] = useUrlParam('instance', validInstanceKeys)
  const instance = instanceParam === null ? undefined : parseInstanceKey(instanceParam)
  // What the open instance's page is titled by: its own name, else where it comes from.
  const instanceTitle = (): string | undefined => {
    if (instance === undefined) return undefined
    const { type, id } = instance
    if (type === 'temperature') return temperatures[id] && sensorLabel(id, temperatures[id])
    if (type === 'relay') return relays[id] && (relays[id].name || id)
    if (type === 'tilt') return tilt[id] && instanceLabel(id, tilt[id], drivers)
    const record = { battery: batteries, solar, charger: chargers, gps }[type][id]
    return record && instanceLabel(id, record, drivers)
  }
  // The open camera lives in `?camera=`, valid only while it names a camera on the bus.
  const validCameraIds = useContentStable(Object.keys(cameraRecords))
  const [cameraParam] = useUrlParam('camera', validCameraIds)
  // The open relay group lives in `?group=`, valid only while it names a group on the shared list
  // (which holds Unassigned, the relays with none).
  const validGroupNames = useContentStable([...relayGroupList])
  const [groupParam] = useUrlParam('group', validGroupNames)
  // A tank view without a reported tank has nothing to show: fall back to the tank list; a driver
  // view without a reported Driver, to the Drivers list.
  const view: SettingsView =
    viewParam === 'relay-group' && groupParam === null
      ? 'relays-page'
      : viewParam === 'tank' && tankParam === null
        ? 'tanks'
        : (viewParam === 'driver' || viewParam === 'driver-info') && driverRow === undefined
          ? 'drivers'
          : (viewParam === 'instance' && instance === undefined) ||
              (viewParam === 'camera' && cameraParam === null)
            ? 'drivers'
            : viewParam === 'instance-history' && instance?.type !== 'solar'
              ? instance === undefined
                ? 'drivers'
                : 'instance'
              : (viewParam ?? 'list')
  // `tank` is titled by the open tank's fluid and `driver` by the open Driver's label; every other
  // view has a fixed title.
  // Back goes to the page you came from. An entity list (Batteries, GPS, Tanks…) is opened from a
  // Driver's page, so it steps back there while a Driver is open (`?driver=`), else to Devices; an
  // instance page steps back to the list of its type; every other view has one fixed parent.
  // An instances list opened from a Driver's page lists that Driver's instances, the ones its page
  // counts; opened from Devices, every one.
  const driverIds = (type: EntityType) =>
    driverRow === undefined
      ? undefined
      : (driverRow.entities.find((entity) => entity.type === type)?.ids ?? [])
  const parentOf = (id: SettingsSubView): SettingsView => {
    if (id === 'instance' && instance) return INSTANCE_LIST[instance.type]
    if (ENTITY_LISTS.includes(id) || id === 'camera') {
      return driverRow === undefined ? 'drivers' : 'driver'
    }
    // A phone opens Widgets straight from General's Home row; the kiosk from its Start page.
    if (id === 'widgets' && isMobile) return 'general'
    return VIEWS[id].parent
  }
  const titleOf = (id: SettingsSubView): string => {
    const fluid = tankParam === null ? undefined : tanks[tankParam]?.fluid_type
    if (id === 'tank' && fluid) return FLUID_LABELS[fluid]
    if (id === 'driver' && driverRow) return driverRow.name
    if (id === 'instance') return instanceTitle() ?? VIEWS.instance.title
    if (id === 'relay-group' && groupParam) return groupParam
    if (id === 'camera' && cameraParam) return cameraRecords[cameraParam]?.name ?? cameraParam
    if (id === 'cellular') return routerName(routerDriver(drivers))
    return pageTitle(id, isMobile) ?? VIEWS[id].title
  }
  // Back at Devices or the top list closes the Driver that was open, so a later list reached some
  // other way (a power-flow tap) does not step back into it. One history entry for both.
  const setView = useCallback(
    (next: SettingsView) => {
      if (next !== 'list' && next !== 'drivers') return setViewParam(next)
      const params = new URLSearchParams(window.location.search)
      if (next === 'list') params.delete('view')
      else params.set('view', next)
      params.delete('driver')
      pushSearchParams(params)
    },
    [setViewParam],
  )
  // `view` and `tank` change together, in one history entry.
  const openTank = useCallback((tankId: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'tank')
    params.set('tank', tankId)
    pushSearchParams(params)
  }, [])
  // Likewise `view` and `group`.
  const openRelayGroup = useCallback((name: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'relay-group')
    params.set('group', name)
    pushSearchParams(params)
  }, [])
  // Back to the Relays page from a group that is gone, without the dead `group` param.
  const closeRelayGroup = useCallback(() => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'relays-page')
    params.delete('group')
    pushSearchParams(params)
  }, [])
  // Likewise `view` and `driver`.
  const openDriver = useCallback((driverKey: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'driver')
    params.set('driver', driverKey)
    pushSearchParams(params)
  }, [])

  // Likewise `view` and `driver`, straight to the Driver's info page (a device page's Driver row).
  const openDriverInfo = useCallback((driverKey: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'driver-info')
    params.set('driver', driverKey)
    pushSearchParams(params)
  }, [])

  // Likewise `view` and `instance`.
  const openInstance = useCallback((key: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'instance')
    params.set('instance', key)
    pushSearchParams(params)
  }, [])

  // Likewise `view` and `camera`; an open Driver stays, so Back returns to it.
  const openCamera = useCallback((cameraId: string) => {
    const params = new URLSearchParams(window.location.search)
    params.set('view', 'camera')
    params.set('camera', cameraId)
    pushSearchParams(params)
  }, [])

  const content = (id: SettingsSubView): ReactNode => {
    switch (id) {
      case 'drivers':
        return (
          <DriversView
            onOpen={openDriver}
            onOpenInstance={openInstance}
            onOpenTank={openTank}
            onOpenCamera={openCamera}
          />
        )
      case 'driver':
        return driverRow === undefined ? null : (
          <DriverView row={driverRow} onOpen={setView} onOpenCamera={openCamera} />
        )
      case 'driver-info':
        return driverRow === undefined ? null : <DriverInfoView row={driverRow} />
      case 'tanks':
        return <TanksView onOpen={openTank} />
      case 'tank':
        return tankParam === null ? null : <TankSettingsView id={tankParam} />
      case 'temperature':
        return <TemperatureView onOpen={openInstance} />
      case 'gps':
        return <GpsView onOpen={openInstance} />
      case 'relays':
        return <RelaysView onOpen={openInstance} />
      case 'heater':
        return <HeaterView />
      case 'batteries':
        return <InstancesView type="battery" ids={driverIds('battery')} onOpen={openInstance} />
      case 'solar':
        return <InstancesView type="solar" ids={driverIds('solar')} onOpen={openInstance} />
      case 'chargers':
        return <InstancesView type="charger" ids={driverIds('charger')} onOpen={openInstance} />
      case 'instance':
        return instance === undefined ? null : (
          <InstanceView
            type={instance.type}
            id={instance.id}
            onOpen={setView}
            onOpenDriver={openDriverInfo}
          />
        )
      case 'camera':
        return cameraParam === null ? null : (
          <CameraView id={cameraParam} drivers={drivers} onOpenLive={onOpenCamera} />
        )
      case 'instance-history':
        return instance === undefined ? null : <SolarHistoryView id={instance.id} />
      case 'general':
        return <GeneralView onOpen={setView} />
      case 'firmware':
        return <FirmwareView />
      case 'about':
        return <AboutView onOpen={setView} />
      case 'credits':
        return <CreditsView />
      case 'alerts':
        return <AlertsView />
      case 'kiosk':
        return <DashboardView navPinned={navPinned} onNavPinnedChange={onNavPinnedChange} />
      case 'appearance':
        return <AppearanceView />
      case 'widgets':
        return <WidgetsView layout={startLayout} onChange={setStartLayout} />
      case 'start-page':
        return (
          <StartPageView
            view={startView}
            onViewChange={setStartView}
            layout={startLayout}
            tiles={startTiles}
            onTilesChange={setStartTiles}
            onOpen={setView}
            sources={startPowerSources}
            temperatures={probes}
          />
        )
      case 'start-power-readings':
        return <PowerReadingsView sources={startPowerSources} onChange={setStartPowerSources} />
      case 'start-rings':
        return <RingsView sources={startPowerSources} onChange={setStartPowerSources} />
      case 'start-temperatures':
        return (
          <TemperaturesView
            sources={startPowerSources}
            onChange={setStartPowerSources}
            temperatures={probes}
          />
        )
      case 'power-page':
        return (
          <PowerPageView
            layout={powerLayout}
            onChange={setPowerLayout}
            showStarter={showStarter}
            onShowStarterChange={setShowStarter}
            batteries={<BatteryChoiceGroups />}
          />
        )
      case 'map-page':
        return <MapPageView theme={mapTheme} onChange={setMapTheme} />
      case 'temperature-page':
        return <TemperaturePageView hidden={hiddenTemperatures} onChange={setHiddenTemperatures} />
      case 'relays-page':
        return <RelaysPageView onOpen={openRelayGroup} />
      case 'relay-group':
        return groupParam === null ? null : (
          <RelayGroupView
            name={groupParam}
            onRenamed={openRelayGroup}
            onRemoved={closeRelayGroup}
          />
        )
      case 'connectivity':
        return <ConnectivityView onOpen={setView} />
      case 'cellular':
        return <CellularView />
      case 'hub':
        return <HubView />
      case 'tailscale':
        return <TailscaleView />
      case 'van':
        return (
          <VanView
            van={vanDetails}
            onChange={(field, value) => setVanDetail(field, vanDetailValue(value))}
          />
        )
    }
  }

  // The top list, as the mobile app's: Devices and General at the root, then the Hub's screens,
  // Advanced (About, and a phone's Cameras and Map) and Profile.
  const topList = (
    <>
      {exit === undefined && <h1 className="px-1 text-base font-medium">Settings</h1>}
      <div className="flex flex-col gap-2">
        <GroupRow
          icon={<Workflow />}
          label="Devices"
          description={driversSummary(drivers)}
          onOpen={() => setView('drivers')}
        />
        <GroupRow
          icon={<Settings2 />}
          label="General"
          description="Preferences, this device, firmware, demo mode"
          onOpen={() => setView('general')}
        />
        <Group title="Hub">
          <GroupRow
            icon={<Monitor />}
            label="Dashboard"
            description="Screen power, brightness, auto-sleep"
            onOpen={() => setView('kiosk')}
          />
          <GroupRow
            icon={<Bell />}
            label="Alerts"
            description={alertsEnabled ? 'Notifications on' : 'Notifications off'}
            onOpen={() => setView('alerts')}
          />
          <GroupRow
            icon={<Wifi />}
            label="Connectivity"
            description={`${routerName(routerDriver(drivers))}, Hub, Tailscale`}
            onOpen={() => setView('connectivity')}
          />
        </Group>
        <Group title="Advanced">
          {/* Frigate's own UI, in a new tab: shown only where this host serves it (never the Kiosk). */}
          {frigateUi && (
            <GroupRow
              icon={<Cctv />}
              label="Detections"
              description="People the cameras saw, with clips (opens Frigate)"
              onOpen={() => window.open(FRIGATE_UI_PATH, '_blank', 'noopener')}
            />
          )}
          {/* Cameras and the Map are tabs on the kiosk; only a phone, where they are none, opens them from here. */}
          {onOpenCameras && (
            <GroupRow
              icon={<Video />}
              label="Cameras"
              description={
                cameras.length === 0
                  ? 'No cameras'
                  : cameras.map((camera) => camera.name).join(', ')
              }
              onOpen={onOpenCameras}
            />
          )}
          {onOpenMap && (
            <GroupRow
              icon={<MapIcon />}
              label="Map"
              description={gpsSummary(Object.values(gps).find(isCompleteGps))}
              onOpen={onOpenMap}
            />
          )}
          <GroupRow
            icon={<Info />}
            label="About"
            description="Version, licence, data credits"
            onOpen={() => setView('about')}
          />
        </Group>
        <Group title="Profile">
          <GroupRow
            icon={<Van />}
            label="Van"
            description={vanDetails.name || 'Vehicle information'}
            onOpen={() => setView('van')}
          />
        </Group>
      </div>
    </>
  )

  // A subpage replaces the app header with its own bar; on the kiosk the top list keeps it, and on a
  // phone the top list has a bar of its own as well, back out of Settings.
  const subpage = view !== 'list' ? view : null
  useHideShellHeader(subpage !== null || exit !== undefined)
  const subpageParent = subpage === null ? 'list' : parentOf(subpage)

  return (
    <section
      aria-label="Settings"
      data-testid="pane-settings"
      className="flex min-h-0 flex-1 flex-col px-4 pb-4"
    >
      {subpage === null && exit !== undefined && (
        <SettingsNavBar
          title="Settings"
          parentTitle={exit.label}
          onBack={exit.onExit}
          action={demoMode ? <DemoBadge onPress={() => setDemoMode(false)} /> : undefined}
        />
      )}
      {subpage !== null && (
        <SettingsNavBar
          title={titleOf(subpage)}
          parentTitle={subpageParent === 'list' ? 'Settings' : titleOf(subpageParent)}
          onBack={() => setView(subpageParent)}
          action={
            <div className="flex items-center gap-1.5">
              {demoMode && <DemoBadge onPress={() => setDemoMode(false)} />}
              {/* On a phone the bar carries no status controls, as the mobile app's Settings
                  screens: Alerts opens from the tabs' header, which this bar covers. */}
              {!isMobile && (
                <UplinkStatusButton
                  tailscale={tailscale}
                  busStatus={busStatus}
                  hub={hub}
                  onOpenSettings={() => setView('connectivity')}
                />
              )}
              {!isMobile && (
                <AlertsButton onClick={onOpenAlerts} count={unseenAlertCount} active={false} />
              )}
              {!isMobile && (
                <DisplaySleepButton displayPower={kiosk.power} onSetPower={setKioskDisplayPower} />
              )}
            </div>
          }
        />
      )}
      {/* Keyed per screen: HeroUI's scroll-driven fade keeps the previous scroller's fully-applied
          start fade when the same element stops overflowing (Chromium leaves the start animation
          `running` at progress 1), so a short driver view inherits the list's top shadow. A fresh
          element starts with an inactive timeline and no fade. */}
      <ScrollShadow
        key={`${view}:${driverParam ?? ''}:${tankParam ?? ''}:${instanceParam ?? ''}`}
        hideScrollBar
        className="min-h-0 flex-1"
      >
        {/* The top gap is padding inside the scroller, so it scrolls away with the content and the
            content slides flush under the bar; a margin outside would clip it 12px below the bar. */}
        <div
          className={cn(
            'flex w-full min-w-0 flex-col gap-3',
            (subpage !== null || isMobile) && 'pt-3',
          )}
        >
          {subpage === null ? topList : content(subpage)}
        </div>
      </ScrollShadow>
    </section>
  )
})
