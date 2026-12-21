import { Stack } from 'expo-router'
import { useEditMode } from '@/components/editing/EditableCards'
import { TanksContent } from '@/components/levels/LevelsContent'
import { Screen } from '@/components/Screen'

/** Tanks: one card per tank, opened from the More tab over the tabs (ADR 0012). */
export default function TanksScreen() {
  const edit = useEditMode('Tanks')
  return (
    <Screen>
      <Stack.Screen options={edit.header} />
      <TanksContent edit={edit} />
    </Screen>
  )
}
