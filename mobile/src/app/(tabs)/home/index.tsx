import { Stack } from 'expo-router'
import { Droplet, Heater as HeaterIcon, LayoutGrid, Sun, Waves } from 'lucide-react-native'
import { memo, useMemo, type ReactNode } from 'react'
import { useCommands } from '@/bus/commands'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import { HeaterCard } from '@/components/heater/HeaterCard'
import { VanMap } from '@/components/map/VanMap'
import { EditableCards, useEditMode } from '@/components/editing/EditableCards'
import { NativeButton } from '@/components/native'
import { flowFromBus } from '@renewvan/core/power'
import { SOLAR_HISTORY_DAYS, SolarCard } from '@/components/power/SolarCard'
import { Screen } from '@/components/Screen'
import { openSettings } from '@/components/settings/routes'
import { EnergyCard } from '@/components/start/EnergyCard'
import { TemperatureCard, TiltCard } from '@/components/start/StartCards'
import { WeatherCard } from '@/components/start/WeatherCard'
import { TankCard } from '@/components/tanks/TankCard'
import { Card, EmptyState, MutedIcon, NoData, TitledCard } from '@/components/ui'
import { useFirstSolarWithHistory } from '@/hooks/useSolarYieldHistory'
import { useNow } from '@/hooks/useNow'
import { heaterDriversOnline } from '@renewvan/core/drivers'
import { iconKey } from '@renewvan/core/icons'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { homeLayoutWithAvailable, shownWidgets, WIDGET_LABELS } from '@/preferences/preferences'
import { useCapabilities } from '@/hooks/useCapabilities'
import { widgetAvailability, type WidgetId } from '@/lib/widgets'
import { Skeleton } from '@/components/home/Skeleton'
import { useTheme } from '@/theme'
import { isCompleteTank, type FluidType, type Tank } from '@/types'

/** Tank levels move slowly; minute resolution is plenty for the severity colour. */
const REFRESH_MS = 30_000

/** The first complete tank of a fluid type, with its bus id; ids are arbitrary, the fluid is the ask. */
function tankOf(tanks: Record<string, Partial<Tank>>, fluid: FluidType) {
  for (const [id, tank] of Object.entries(tanks)) {
    if (isCompleteTank(tank) && tank.fluid_type === fluid) return { id, tank }
  }
  return undefined
}

/**
 * The Home tab: the dashboard's phone Start page, one widget per reading, stacked. Which widgets,
 * and in what order, is this phone's own choice (Settings › Home). Each widget draws its own empty
 * state, so a van without a heater or a tilt sensor still gets a tidy page. Holding a widget edits
 * the page in place, as a phone's home screen does: drag it anywhere, or hide one with its (−)
 * badge, then Done. Settings › Home has the full editor, hidden widgets included.
 */
export default function StartTab() {
  const { colors } = useTheme()
  const { state, demoMode, primaryBattery, entityIcons, settled } = useRenewvanBus()
  const van = useLiveVan()
  const capabilities = useCapabilities()
  const commands = useCommands()
  const { homeLayout, powerLayout, update } = usePreferences()
  const edit = useEditMode()
  const layout = shownWidgets(homeLayout)
  const now = useNow(REFRESH_MS)
  const { batteries, solar, chargers, tanks, heaters, temperatures } = state
  const solarRecord = useFirstSolarWithHistory(solar, SOLAR_HISTORY_DAYS)
  const choice = primaryBattery ?? undefined
  const flow = useMemo(
    () => flowFromBus(batteries, solar, chargers, choice),
    [batteries, solar, chargers, choice],
  )

  const tankWidget = (fluid: FluidType, title: string, Icon: typeof Droplet) => {
    const found = tankOf(tanks, fluid)
    return found ? (
      <TankCard tank={found.tank} now={now} icon={entityIcons[iconKey('tank', found.id)]} />
    ) : (
      <TitledCard icon={<MutedIcon icon={Icon} />} title={title}>
        <NoData icon={<MutedIcon icon={Icon} />} label={title} />
      </TitledCard>
    )
  }

  const widget = (id: WidgetId): ReactNode => {
    switch (id) {
      case 'weather':
        return <WeatherCard gps={state.gps} temperatures={temperatures} />
      case 'temperature':
        return <TemperatureCard temperatures={temperatures} />
      case 'map':
        // Edge to edge: no title row, no padding. The map is the card.
        return (
          <Card>
            <VanMap variant="card" onExpand={() => openSettings('map')} />
          </Card>
        )
      case 'energy':
        return (
          <EnergyCard flow={flow} batteries={batteries} selection={choice} layout={powerLayout} />
        )
      case 'heater': {
        const heaterId = Object.keys(heaters).sort()[0]
        return heaterId === undefined ? (
          <TitledCard icon={<MutedIcon icon={HeaterIcon} />} title="Heater">
            <NoData icon={<MutedIcon icon={HeaterIcon} />} label="Heater" />
          </TitledCard>
        ) : (
          <HeaterCard
            id={heaterId}
            heater={heaters[heaterId]}
            frozen={heaterFrozen}
            commands={commands}
            variant="widget"
          />
        )
      }
      case 'solar': {
        // No card until a controller publishes: there is nothing to say about solar a van lacks.
        const record = solarRecord
        return record ? (
          <TitledCard icon={<MutedIcon icon={Sun} />} title="Solar production">
            <SolarCard solar={record} />
          </TitledCard>
        ) : null
      }
      case 'tilt':
        return <TiltCard tilt={van.tilt.record} />
      case 'fresh-water':
        return tankWidget('fresh_water', 'Fresh water', Droplet)
      case 'grey-water':
        return tankWidget('grey_water', 'Grey water', Waves)
    }
  }

  // What each widget draws from. A widget re-renders only when one of these changes, not on every
  // bus message: the van reports several readings a second, and re-rendering every widget for
  // each one kept the JS thread busy. `colors` changes with the theme.
  const heaterFrozen = demoMode || !heaterDriversOnline(state)
  const inputsOf = (id: WidgetId): readonly unknown[] => {
    switch (id) {
      case 'weather':
        return [colors, state.gps, temperatures]
      case 'temperature':
        return [colors, temperatures]
      case 'map':
        return [colors]
      case 'energy':
        return [colors, flow, powerLayout, batteries, choice]
      case 'heater':
        return [colors, heaters, heaterFrozen, commands]
      case 'solar':
        return [colors, solarRecord]
      case 'tilt':
        return [colors, van.tilt]
      case 'fresh-water':
      case 'grey-water':
        return [colors, tanks, now, entityIcons]
    }
  }

  // Nothing at all on the settled bus: the map and a line, whatever the layout says.
  const emptyVan = settled && Object.values(capabilities).every((c) => c.state === 'absent')
  const visible = emptyVan ? layout.filter((id) => id === 'map') : layout

  // The widgets drawn on the page, in order. Solar draws nothing until a controller publishes, so
  // it takes no place in the list either.
  const onPage = visible.filter(
    (id) =>
      widgetAvailability(id, capabilities) !== 'unavailable' &&
      (id !== 'solar' || solarRecord !== undefined),
  )
  // Editing changes only these, as Settings › Home does: every other widget keeps its saved place
  // and whether it is shown.
  const setOnPage = (next: readonly WidgetId[]) =>
    update({ homeLayout: homeLayoutWithAvailable(homeLayout, onPage, next) })

  return (
    <Screen>
      <Stack.Screen options={edit.header} />
      {layout.length === 0 ? (
        <>
          <EmptyState
            icon={<LayoutGrid size={20} color={colors.muted} />}
            title="No widgets on Home."
            detail="Choose what to show here in Settings."
          />
          <NativeButton label="Choose widgets" onPress={() => openSettings('widgets')} />
        </>
      ) : (
        <>
          <EditableCards
            ids={onPage}
            edit={edit}
            labelOf={(id) => WIDGET_LABELS[id]}
            onChange={setOnPage}
            renderCard={(id) =>
              widgetAvailability(id, capabilities) === 'loading' ? (
                <Skeleton />
              ) : (
                <WidgetSlot inputs={inputsOf(id)} render={() => widget(id)} />
              )
            }
          />
          {emptyVan ? (
            <EmptyState
              icon={<LayoutGrid size={20} color={colors.muted} />}
              title="No devices on this van yet."
              detail="Install a driver on the hub and its widgets appear here."
            />
          ) : null}
        </>
      )}
    </Screen>
  )
}

/**
 * One widget, keyed by its id so reordering moves cards instead of rebuilding them. It draws again
 * only when one of its `inputs` changes (compared one by one); `render` is ignored for that.
 */
const WidgetSlot = memo(
  function WidgetSlot({ render }: { inputs: readonly unknown[]; render: () => ReactNode }) {
    return <>{render()}</>
  },
  (prev, next) =>
    prev.inputs.length === next.inputs.length &&
    prev.inputs.every((input, index) => Object.is(input, next.inputs[index])),
)
