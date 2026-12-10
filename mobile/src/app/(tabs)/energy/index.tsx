import { CarBattery, Sun, Zap } from 'lucide-react-native'
import { Stack } from 'expo-router'
import { useMemo, type ReactNode } from 'react'
import { withoutStarter } from '@renewvan/core/power'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { ChargerCard } from '@/components/power/ChargerCard'
import { EditableCards, useEditMode } from '@/components/editing/EditableCards'
import { usePageCards } from '@/components/editing/usePageCards'
import { ENERGY_CARD_LABELS, energyCards, type EnergyCard } from '@/components/power/sections'
import { PowerFlow } from '@/components/power/PowerFlow'
import { SOLAR_HISTORY_DAYS, SolarCard } from '@/components/power/SolarCard'
import { StarterBatteryCard } from '@/components/power/StarterBatteryCard'
import { SourceLabel } from '@/components/power/SourceLabel'
import { batterySourceName } from '@/components/power/sourceName'
import { Screen } from '@/components/Screen'
import { openSettings } from '@/components/settings/routes'
import { batteryChoiceOptions } from '@renewvan/core/van'
import { batteryDial } from '@renewvan/core/dial'
import { BatteryDial } from '@/components/start/CockpitDial'
import { EmptyState, NoData, TitledCard } from '@/components/ui'
import { useFirstSolarWithHistory } from '@/hooks/useSolarYieldHistory'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { useTheme } from '@/theme'

/**
 * The Energy tab: the power flow and the battery's dial (Home's Energy widget, unfolded) when a
 * battery exists, the solar controller's harvest and every charger, as cards this phone can
 * reorder and hide (held, or in Settings › Energy). Which battery both read is the shared Primary battery choice on the bus, so it
 * agrees with the dashboard; it, and the Starter battery choice, open from their cards.
 */
export default function PowerTab() {
  const { colors } = useTheme()
  const van = useLiveVan()
  const { powerLayout, showStarter } = usePreferences()
  const { capabilities, flow } = van
  // The diagram without the starter battery when this phone hides it (Settings › Energy); the
  // Starter battery card has its own say, in the card list.
  const shownFlow = useMemo(() => (showStarter ? flow : withoutStarter(flow)), [showStarter, flow])
  const available = energyCards(capabilities, flow.starter !== undefined)
  const loading = [capabilities.battery, capabilities.solar, capabilities.charger].some(
    (capability) => capability.state === 'loading',
  )
  const solarRecord = useFirstSolarWithHistory(van.firstSolar, SOLAR_HISTORY_DAYS)
  const battery = batteryDial(van.primaryBattery?.battery)
  const edit = useEditMode()
  // A shared battery choice opens from its card once there is something to choose between.
  const primaryChoice = batteryChoiceOptions(van, 'primary')
  const starterChoice = batteryChoiceOptions(van, 'starter')
  const { shown, edit: editCards } = usePageCards('energy', available)

  if (available.length === 0) {
    return (
      <Screen>
        <EmptyState
          icon={<Zap size={20} color={colors.muted} />}
          title={loading ? 'Loading energy…' : 'No energy devices on this van.'}
          detail={
            loading
              ? 'Looking for batteries, solar controllers and chargers.'
              : 'Battery, solar and charger readings appear here when their drivers are installed.'
          }
        />
      </Screen>
    )
  }

  const cards: Record<EnergyCard, () => ReactNode> = {
    power: () => (
      <TitledCard
        icon={<Zap size={16} color={colors.muted} />}
        title="Power"
        right={<SourceLabel name={batterySourceName(van)} />}
      >
        {flow.nodes.battery.present ? (
          <PowerFlow flow={shownFlow} layout={powerLayout} />
        ) : (
          <NoData icon={<Zap size={16} color={colors.muted} />} label="Power" />
        )}
      </TitledCard>
    ),
    battery: () => (
      <TitledCard
        icon={<CarBattery size={16} color={colors.muted} />}
        title="Battery"
        right={
          <SourceLabel
            name={
              batterySourceName(van) ??
              (primaryChoice.choosable ? primaryChoice.current : undefined)
            }
            label="choose the primary battery"
            onPress={primaryChoice.choosable ? () => openSettings('primary-battery') : undefined}
          />
        }
      >
        {battery ? (
          <BatteryDial view={battery} />
        ) : (
          <NoData icon={<CarBattery size={16} color={colors.muted} />} label="Battery" />
        )}
      </TitledCard>
    ),
    starter: () => (
      <StarterBatteryCard
        starter={flow.starter}
        right={
          <SourceLabel
            name={starterChoice.choosable ? starterChoice.current : undefined}
            label="choose the starter battery"
            onPress={starterChoice.choosable ? () => openSettings('starter-battery') : undefined}
          />
        }
      />
    ),
    solar: () => (
      <TitledCard icon={<Sun size={16} color={colors.muted} />} title="Solar production">
        {solarRecord ? (
          <SolarCard solar={solarRecord} />
        ) : (
          <NoData icon={<Sun size={16} color={colors.muted} />} label="Solar production" />
        )}
      </TitledCard>
    ),
    chargers: () => <ChargerCard />,
  }

  return (
    <Screen>
      <Stack.Screen options={edit.header} />
      <EditableCards
        ids={shown}
        edit={edit}
        labelOf={(id) => ENERGY_CARD_LABELS[id]}
        onChange={(next) => editCards(shown, next)}
        settings="power-page"
        renderCard={(id) => cards[id]()}
      />
    </Screen>
  )
}
