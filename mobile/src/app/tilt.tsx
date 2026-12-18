import { Stack } from 'expo-router'
import { Move3d } from 'lucide-react-native'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { usePageHeaderOptions } from '@/components/AppHeader'
import { Screen } from '@/components/Screen'
import { VanTiltCard } from '@/components/start/StartCards'
import { EmptyState } from '@/components/ui'
import { useTheme } from '@/theme'

/** Tilt: the van's roll and pitch, opened from the More tab over the tabs (ADR 0011). */
export default function TiltScreen() {
  const { colors } = useTheme()
  const { capabilities } = useLiveVan()
  const header = usePageHeaderOptions('Tilt')
  const { state } = capabilities.tilt
  return (
    <Screen>
      <Stack.Screen options={header} />
      {state === 'present' ? (
        <VanTiltCard stacked />
      ) : (
        <EmptyState
          icon={<Move3d size={20} color={colors.muted} />}
          title={state === 'loading' ? 'Loading the tilt…' : 'No tilt sensor on this van.'}
          detail={
            state === 'loading'
              ? 'Looking for a tilt sensor.'
              : 'Roll and pitch appear here when the tilt driver is installed.'
          }
        />
      )}
    </Screen>
  )
}
