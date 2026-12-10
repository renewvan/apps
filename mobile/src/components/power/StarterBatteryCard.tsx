import { CarBattery } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { starterSourceNote, type StarterBattery } from '@renewvan/core/power'
import { CarBatteryGauge } from './CarBatteryGauge'
import { Chip, MutedIcon, NoData, TitledCard } from '@/components/ui'
import { useTheme } from '@/theme'

/** The starter battery's reading: the voltage, whether its driver calls it low, and its source. */
export function StarterBatteryReadout({
  starter,
  titled = false,
}: {
  starter: StarterBattery
  /** Name the reading above it, where no card header does (a slide). */
  titled?: boolean
}) {
  const { colors } = useTheme()
  return (
    <View
      accessible
      accessibilityLabel={`Starter battery: ${starter.voltage.toFixed(2)} volts${starter.low ? ', low' : ''}`}
      style={styles.body}
    >
      {titled && (
        <Text style={{ color: colors.muted, fontSize: 14, marginBottom: 10 }}>Starter battery</Text>
      )}
      <CarBatteryGauge starter={starter} />
      <Chip label={starter.low ? 'Low' : 'OK'} tone={starter.low ? 'danger' : 'success'} />
      <Text style={{ color: colors.muted, fontSize: 12 }}>{starterSourceNote(starter)}</Text>
    </View>
  )
}

/**
 * The van's starter battery: its voltage, and whether its driver calls it low (the app applies no
 * threshold of its own). Energy draws it by default; Home offers it as an optional widget, and its
 * Energy widget a slide. With no reading it says so, as every other card does.
 */
export function StarterBatteryCard({
  starter,
  right,
}: {
  starter: StarterBattery | undefined
  /** The header's right side: on Energy, which instance it is and where to choose it. */
  right?: ReactNode
}) {
  return (
    <TitledCard
      icon={<MutedIcon icon={CarBattery} />}
      title="Starter battery"
      right={right}
      // Room between the header and the battery under it.
      contentStyle={styles.content}
    >
      {starter ? (
        <StarterBatteryReadout starter={starter} />
      ) : (
        <NoData icon={<MutedIcon icon={CarBattery} />} label="Starter battery" />
      )}
    </TitledCard>
  )
}

const styles = StyleSheet.create({
  content: { marginTop: 10 },
  body: { alignItems: 'center', gap: 8, paddingTop: 4 },
})
