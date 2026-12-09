import {
  Bell,
  Car,
  Gauge,
  House,
  Map as MapIcon,
  MapPin,
  Monitor,
  Repeat2,
  Settings2,
  SlidersHorizontal,
  Smartphone,
  SunMoon,
  Thermometer,
  Wifi,
  Workflow,
  Zap,
} from 'lucide-react-native'
import { Linking } from 'react-native'
import { useAlerts } from '@/alerts/AlertsProvider'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import {
  driversSummary,
  unsupportedDrivers,
  routerDriver,
  routerName,
} from '@renewvan/core/drivers'
import { gpsSummary } from '@renewvan/core/sensors'
import { locationPermissionLabel } from '@/location/position'
import { usePosition } from '@/location/usePosition'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { shownWidgets } from '@/preferences/preferences'
import { useSession } from '@/session/SessionProvider'
import { useTheme } from '@/theme'
import { isCompleteGps } from '@/types'
import { THEME_OPTIONS } from './general'
import { Group, NavRow, SettingsScreen } from './kit'
import { openSettings } from './routes'
import { useSettingsData } from './useSettingsData'

/**
 * Settings: device configuration and General (firmware of the hub, this app and the Drivers, and
 * the van-wide Demo mode) at the root, then Preferences (each tab's own choices), the hub, advanced screens and
 * this phone, then My Van (the van's details) at the bottom.
 */
export function SettingsHome() {
  const { colors } = useTheme()
  const { drivers, state } = useSettingsData()
  const { connection } = useSession()
  const { status, settled } = useRenewvanBus()
  const { openCount } = useAlerts()
  const { alertsEnabled, homeLayout, theme, van } = usePreferences()
  const { status: locationStatus } = usePosition()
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
        description="Firmware, demo mode"
        onPress={() => openSettings('general')}
      />
      <Group title="Preferences">
        <NavRow
          icon={<House {...icon} />}
          label="Home"
          description={`${shownWidgets(homeLayout).length} widgets shown`}
          onPress={() => openSettings('widgets')}
        />
        <NavRow
          icon={<Zap {...icon} />}
          label="Energy"
          description="Cards, power layout"
          onPress={() => openSettings('power-page')}
        />
        <NavRow
          icon={<SlidersHorizontal {...icon} />}
          label="Controls"
          description="Panel order, relay groups"
          onPress={() => openSettings('relays-page')}
        />
        <NavRow
          icon={<Gauge {...icon} />}
          label="Levels"
          description="Tanks and temperature sensors"
          onPress={() => openSettings('levels-page')}
        />
        <NavRow
          icon={<Thermometer {...icon} />}
          label="Climate"
          description="Heaters"
          onPress={() => openSettings('climate-page')}
        />
      </Group>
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
      </Group>
      <Group title="This phone">
        <NavRow
          icon={<SunMoon {...icon} />}
          label="Appearance"
          description={`Theme: ${THEME_OPTIONS.find((option) => option.key === theme)?.label}`}
          onPress={() => openSettings('appearance')}
        />
        <NavRow
          icon={<MapPin {...icon} />}
          label="Location"
          description={locationPermissionLabel(locationStatus)}
          onPress={() => void Linking.openSettings()}
        />
        <NavRow
          icon={<Smartphone {...icon} />}
          label="Connection"
          description={connection?.target.display ?? 'Not connected'}
          attention={status === 'disconnected'}
          onPress={() => openSettings('connection')}
        />
      </Group>
      <Group title="My Van">
        <NavRow
          icon={<Car {...icon} />}
          label="Van"
          description={van.name || 'Vehicle information'}
          onPress={() => openSettings('van')}
        />
      </Group>
    </SettingsScreen>
  )
}
