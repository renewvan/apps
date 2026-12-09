import { THEME_CHOICES, THEME_LABELS, useTheme } from '@/hooks/useTheme'
import { Card, ChoiceRow } from '../shared/ChoiceRow'
import { Group } from '../shared/Group'

const CHOICES = THEME_CHOICES.map((value) => ({ value, label: THEME_LABELS[value] }))

/**
 * Settings › General › This device › Appearance (`?view=appearance`): the theme, System (the
 * device's colour scheme), Light or Dark, applied at once. This browser's own, as the mobile app's
 * theme is the phone's.
 */
export function AppearanceView() {
  const [theme, setTheme] = useTheme()
  return (
    <Group title="Theme">
      <Card>
        <ChoiceRow label="Theme" choices={CHOICES} value={theme} onChange={setTheme} />
      </Card>
      <p className="text-muted px-1 text-sm">
        This device&apos;s own. The mobile app and every other screen keep their own theme.
      </p>
    </Group>
  )
}
