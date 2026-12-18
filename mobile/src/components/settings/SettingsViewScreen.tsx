import { useLocalSearchParams } from 'expo-router'
import type { ReactNode } from 'react'
import { instanceLabel, parseInstanceKey, routerDriver, routerName } from '@renewvan/core/drivers'
import { FLUID_LABELS } from '@renewvan/core/tank'
import { sensorLabel } from '@renewvan/core/sensors'
import { CellularView, ConnectivityView, HubView, TailscaleView } from './connectivity'
import {
  CameraDeviceView,
  DevicesView,
  DriverInfoView,
  DriverView,
  GpsListView,
  HeaterView,
  InstancesView,
  InstanceView,
  RelaysListView,
  TanksView,
  TankView,
  TemperatureListView,
} from './devices'
import {
  AboutView,
  CreditsView,
  AppearanceView,
  AlertsView,
  ConnectionView,
  FirmwareView,
  GeneralView,
  KioskView,
  MapPageView,
  PowerPageView,
  RelayGroupView,
  RelaysPageView,
  VanView,
  WidgetsView,
} from './general'
import { DirectControlView } from '@/components/ble/DirectControlView'
import { BatteryChoiceView } from '@/components/power/BatteryChoiceView'
import { HubWakeView } from '@/components/ble/HubWakeView'
import { VanMap } from '@/components/map/VanMap'
import { CameraLiveView, CamerasView } from '@/components/cameras/CamerasView'
import { DetectionsScreen, DetectionView } from '@/components/detections/DetectionsView'
import { Empty, SettingsScreen } from './kit'
import { ClimatePageView, LevelsPageView } from './pages'
import { isSettingsView, type SettingsView } from './routes'
import { useSettingsData, type SettingsData } from './useSettingsData'

const TITLES: Record<SettingsView, string> = {
  devices: 'Devices',
  driver: 'Driver',
  'driver-info': 'Driver',
  tanks: 'Tanks',
  tank: 'Tank',
  temperature: 'Temperature',
  gps: 'GPS',
  relays: 'Relays',
  heater: 'Heater',
  batteries: 'Batteries',
  'primary-battery': 'Primary battery',
  'starter-battery': 'Starter battery',
  solar: 'Solar Chargers',
  chargers: 'Chargers',
  instance: 'Device',
  general: 'General',
  firmware: 'Firmware',
  about: 'About',
  credits: 'Data credits',
  kiosk: 'Dashboard',
  appearance: 'Appearance',
  'map-page': 'Map',
  alerts: 'Alerts',
  widgets: 'Home',
  'power-page': 'Energy',
  'levels-page': 'Levels',
  'climate-page': 'Climate',
  'relays-page': 'Controls',
  'relay-group': 'Group',
  connectivity: 'Connectivity',
  cellular: 'Cellular',
  hub: 'Hub',
  tailscale: 'Tailscale',
  van: 'Van',
  map: 'Map',
  cameras: 'Cameras',
  camera: 'Camera',
  'camera-device': 'Camera',
  detections: 'Detections',
  detection: 'Detection',
  automation: 'Automation',
  connection: 'Connection',
  'hub-wake': 'Wake hub',
  'direct-control': 'Direct control',
}

/** The app bar's title: the thing itself where the screen is about one (a driver, a tank, a relay). */
function titleOf(view: SettingsView, id: string | undefined, data: SettingsData): string {
  const { state, drivers } = data
  if (id !== undefined) {
    if (view === 'driver' || view === 'driver-info') {
      return drivers.find((row) => row.key === id)?.name ?? TITLES[view]
    }
    if (view === 'tank') {
      const fluid = state.tanks[id]?.fluid_type
      return fluid ? FLUID_LABELS[fluid] : id
    }
    if (view === 'relay-group') return id
    if (view === 'camera' || view === 'camera-device') return state.cameras[id]?.name ?? id
    if (view === 'instance') {
      const instance = parseInstanceKey(id)
      if (instance === undefined) return TITLES.instance
      const { type, id: instanceId } = instance
      if (type === 'temperature') {
        const sensor = state.temperatures[instanceId]
        return sensor ? sensorLabel(instanceId, sensor) : instanceId
      }
      if (type === 'relay') return state.relays[instanceId]?.name || instanceId
      const records = {
        battery: state.batteries,
        solar: state.solar,
        charger: state.chargers,
        gps: state.gps,
        tilt: state.tilt,
      }[type]
      return instanceLabel(instanceId, records[instanceId] ?? {}, drivers)
    }
  }
  if (view === 'cellular') return routerName(routerDriver(drivers))
  return TITLES[view]
}

const BLUETOOTH_VIEWS: readonly SettingsView[] = ['hub-wake', 'direct-control']

const NEEDS_ID: readonly SettingsView[] = [
  'driver',
  'driver-info',
  'tank',
  'instance',
  'relay-group',
  'camera',
  'camera-device',
  'detection',
]

function content(view: SettingsView, id: string): ReactNode {
  switch (view) {
    case 'devices':
      return <DevicesView />
    case 'driver':
      return <DriverView id={id} />
    case 'driver-info':
      return <DriverInfoView id={id} />
    case 'tanks':
      return <TanksView />
    case 'tank':
      return <TankView id={id} />
    case 'temperature':
      return <TemperatureListView />
    case 'gps':
      return <GpsListView />
    case 'relays':
      return <RelaysListView />
    case 'heater':
      return <HeaterView />
    case 'batteries':
      return <InstancesView type="battery" driver={id} />
    case 'primary-battery':
      return <BatteryChoiceView choice="primary" />
    case 'starter-battery':
      return <BatteryChoiceView choice="starter" />
    case 'solar':
      return <InstancesView type="solar" driver={id} />
    case 'chargers':
      return <InstancesView type="charger" driver={id} />
    case 'instance':
      return <InstanceView id={id} />
    case 'general':
      return <GeneralView />
    case 'firmware':
      return <FirmwareView />
    case 'about':
      return <AboutView />
    case 'credits':
      return <CreditsView />
    case 'kiosk':
      return <KioskView />
    case 'appearance':
      return <AppearanceView />
    case 'map-page':
      return <MapPageView />
    case 'alerts':
      return <AlertsView />
    case 'widgets':
      return <WidgetsView />
    case 'power-page':
      return <PowerPageView />
    case 'levels-page':
      return <LevelsPageView />
    case 'climate-page':
      return <ClimatePageView />
    case 'relays-page':
      return <RelaysPageView />
    case 'relay-group':
      return <RelayGroupView id={id} />
    case 'connectivity':
      return <ConnectivityView />
    case 'cellular':
      return <CellularView />
    case 'hub':
      return <HubView />
    case 'tailscale':
      return <TailscaleView />
    case 'van':
      return <VanView />
    case 'map':
      // Drawn full-bleed by the screen itself (see below), never inside the scrolling column.
      return null
    case 'cameras':
      return <CamerasView />
    case 'camera':
      return <CameraLiveView id={id} />
    case 'camera-device':
      return <CameraDeviceView id={id} />
    case 'detections':
      // Drawn by `SettingsViewScreen` itself: it owns the paging.
      return null
    case 'detection':
      return <DetectionView id={id} />
    case 'automation':
      return <Empty>Automation is not available yet.</Empty>
    case 'connection':
      return <ConnectionView />
    case 'hub-wake':
      return <HubWakeView />
    case 'direct-control':
      return <DirectControlView />
  }
}

/**
 * Every Settings screen below the top list. `view` and `id` come from the route, so a screen is a
 * real entry on the native stack: Back, the back gesture and a deep link all work on it.
 */
export function SettingsViewScreen() {
  const params = useLocalSearchParams<{ view: string; id?: string }>()
  const data = useSettingsData()
  const id = typeof params.id === 'string' && params.id !== '' ? params.id : undefined

  if (!isSettingsView(params.view) || (NEEDS_ID.includes(params.view) && id === undefined)) {
    return (
      <SettingsScreen title="Settings">
        <Empty>There is no such setting.</Empty>
      </SettingsScreen>
    )
  }
  if (params.view === 'map') {
    // The map is the screen: edge to edge under the app bar, with its own gestures.
    return (
      <SettingsScreen title={TITLES.map} scroll={false}>
        <VanMap variant="page" />
      </SettingsScreen>
    )
  }
  if (params.view === 'detections') return <DetectionsScreen />
  return (
    <SettingsScreen
      title={titleOf(params.view, id, data)}
      // Over Bluetooth, not the bus: "changes will not be sent" would be wrong there.
      banner={!BLUETOOTH_VIEWS.includes(params.view)}
    >
      {content(params.view, id ?? '')}
    </SettingsScreen>
  )
}
