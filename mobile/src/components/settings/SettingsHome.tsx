import {
  Bell,
  Car,
  Info,
  Map as MapIcon,
  Monitor,
  Repeat2,
  Settings2,
  UserRound,
  Video,
  Wifi,
  Workflow,
} from 'lucide-react-native'
import { useAlerts } from '@/alerts/AlertsProvider'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import {
  driversSummary,
  unsupportedDrivers,
  routerDriver,
  routerName,
} from '@renewvan/core/drivers'
import { gpsSummary } from '@renewvan/core/sensors'
import { useFrigateAvailable } from '@/components/detections/useDetections'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { useTheme } from '@/theme'
import { isCompleteGps } from '@/types'
import { Group, NavRow, SettingsScreen } from './kit'
import { openSettings } from './routes'
import { useSettingsData } from './useSettingsData'

/**
 * Settings: device configuration and General (each tab's preferences, this phone, firmware and
 * the van-wide Demo mode) at the root, then the hub and advanced screens, then Profile (the van's
 * details) at the bottom. About sits under Advanced.
 */
export function SettingsHome() {
  const { colors } = useTheme()
  const { drivers, state } = useSettingsData()
  const { settled } = useRenewvanBus()
  const { openCount } = useAlerts()
  const { alertsEnabled } = usePreferences()
  const { vanDetails, cameras } = useLiveVan()
  const frigate = useFrigateAvailable()
  const icon = { size: 22, color: colors.muted }
  return (
    <SettingsScreen title="Settings">
      <NavRow
        icon={<Workflow {...icon} />}
        label="Devices"
        description={driversSummary(drivers)}
        attention={settled && unsupportedDrivers(state).length > 0}
        onPress={() => openSettings('devices')}
      />
      <NavRow
        icon={<Settings2 {...icon} />}
        label="General"
        description="Preferences, this phone, firmware, demo mode"
        onPress={() => openSettings('general')}
      />
      <Group title="Hub">
        <NavRow
          icon={<Monitor {...icon} />}
          label="Dashboard"
          description="Screen power, brightness, auto-sleep"
          onPress={() => openSettings('kiosk')}
        />
        <NavRow
          icon={<Bell {...icon} />}
          label="Alerts"
          description={
            openCount > 0
              ? `${openCount} open, notifications ${alertsEnabled ? 'on' : 'off'}`
              : alertsEnabled
                ? 'Notifications on'
                : 'Notifications off'
          }
          attention={openCount > 0}
          onPress={() => openSettings('alerts')}
        />
        <NavRow
          icon={<Wifi {...icon} />}
          label="Connectivity"
          description={`${routerName(routerDriver(drivers))}, Hub, Tailscale`}
          onPress={() => openSettings('connectivity')}
        />
      </Group>
      <Group title="Advanced">
        <NavRow
          icon={<Video {...icon} />}
          label="Cameras"
          description={
            cameras.length === 0 ? 'No cameras' : cameras.map((camera) => camera.name).join(', ')
          }
          onPress={() => openSettings('cameras')}
        />
        {frigate ? (
          <NavRow
            icon={<UserRound {...icon} />}
            label="Detections"
            description="Person Detections, snapshots and clips"
            onPress={() => openSettings('detections')}
          />
        ) : null}
        <NavRow
          icon={<MapIcon {...icon} />}
          label="Map"
          description={gpsSummary(Object.values(state.gps).find(isCompleteGps))}
          onPress={() => openSettings('map')}
        />
        <NavRow
          icon={<Repeat2 {...icon} />}
          label="Automation"
          description="Not available yet"
          onPress={() => openSettings('automation')}
        />
        <NavRow
          icon={<Info {...icon} />}
          label="About"
          description="Version, licence, data credits"
          onPress={() => openSettings('about')}
        />
      </Group>
      <Group title="Profile">
        <NavRow
          icon={<Car {...icon} />}
          label="Van"
          description={vanDetails.name || 'Vehicle information'}
          onPress={() => openSettings('van')}
        />
      </Group>
    </SettingsScreen>
  )
}
