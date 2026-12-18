import { Stack } from 'expo-router'
import { View } from 'react-native'
import { useAppHeaderOptions } from '@/components/AppHeader'
import { reportTabPageHeight } from '@/components/more/tabBarHeight'
import { useTheme } from '@/theme'

/**
 * A tab's own stack. Its first page wears the app header (logo left, bell right); a page pushed
 * onto it sets its own header with a back arrow (Settings screens do, through `SettingsScreen`).
 * It reports its height, which gives the More drawer the tab bar's.
 */
export function TabStack() {
  const { colors } = useTheme()
  const header = useAppHeaderOptions()
  return (
    <View style={{ flex: 1 }} onLayout={(e) => reportTabPageHeight(e.nativeEvent.layout.height)}>
      <Stack
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
      >
        <Stack.Screen name="index" options={header} />
      </Stack>
    </View>
  )
}
