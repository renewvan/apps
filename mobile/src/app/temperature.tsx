import { Stack } from 'expo-router'
import { useEditMode } from '@/components/editing/EditableCards'
import { TemperatureContent } from '@/components/levels/LevelsContent'
import { Screen } from '@/components/Screen'

/** Temperature: one card per sensor, opened from the More tab over the tabs (ADR 0012). */
export default function TemperatureScreen() {
  const edit = useEditMode('Temperature')
  return (
    <Screen>
      <Stack.Screen options={edit.header} />
      <TemperatureContent edit={edit} />
    </Screen>
  )
}
