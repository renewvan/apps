import { CarBattery } from 'lucide-react-native'
import { StyleSheet, Text, View } from 'react-native'
import { starterSourceNote, type StarterBattery } from '@renewvan/core/power'
import { Chip, MutedIcon, NoData, TitledCard, tabular } from '@/components/ui'
import { useTheme } from '@/theme'

/** The starter battery's reading: the voltage, whether its driver calls it low, and its source. */
export function StarterBatteryReadout({
  starter,
  titled = false,
}: {
  starter: StarterBattery
  /** Name the reading above it, as the Battery dial does, where no card header does (a slide). */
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
        <>
          <CarBattery size={16 * 1.2} color={colors.muted} />
          <Text style={{ color: colors.muted, fontSize: 14 }}>Starter battery</Text>
        </>
      )}
      <Text style={[styles.value, { color: starter.low ? colors.danger : colors.foreground }]}>
        {starter.voltage.toFixed(1)}
        <Text style={[styles.unit, { color: colors.accent }]}> V</Text>
      </Text>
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
export function StarterBatteryCard({ starter }: { starter: StarterBattery | undefined }) {
  return (
    <TitledCard icon={<MutedIcon icon={CarBattery} />} title="Starter battery">
      {starter ? (
        <StarterBatteryReadout starter={starter} />
      ) : (
        <NoData icon={<MutedIcon icon={CarBattery} />} label="Starter battery" />
      )}
    </TitledCard>
  )
}

const styles = StyleSheet.create({
  body: { alignItems: 'center', gap: 8, paddingTop: 4 },
  value: { fontSize: 48, lineHeight: 52, fontWeight: '300', fontStyle: 'italic', ...tabular },
  unit: { fontSize: 20, fontWeight: '700', fontStyle: 'normal' },
})
