import { Bell, Car, Monitor, Settings2, Wifi, Workflow } from 'lucide-react-native'
import { useAlerts } from '@/alerts/AlertsProvider'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import {
  driversSummary,
  unsupportedDrivers,
  routerDriver,
  routerName,
} from '@renewvan/core/drivers'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { useTheme } from '@/theme'
import { SystemGroup } from './general'
import { Group, NavRow, SettingsScreen } from './kit'
import { openSettings } from './routes'
import { useSettingsData } from './useSettingsData'

/**
 * Settings: device configuration and General (each tab's preferences, this phone) at the root,
 * then the hub screens, System (firmware, About, Automation, the van-wide Demo mode), then Profile (the van's
 * details) at the bottom. Cameras, Detections, the map and Direct control are in the More tab.
 */
export function SettingsHome() {
  const { colors } = useTheme()
  const { drivers, state } = useSettingsData()
  const { settled } = useRenewvanBus()
  const { openCount } = useAlerts()
  const { alertsEnabled } = usePreferences()
  const { vanDetails } = useLiveVan()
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
        description="Preferences, this phone"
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
      <SystemGroup />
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
