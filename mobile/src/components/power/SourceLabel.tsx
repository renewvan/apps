import { ChevronRight } from 'lucide-react-native'
import { Pressable, StyleSheet, Text } from 'react-native'
import { useTheme } from '@/theme'

/**
 * A card header's source name. With `onPress` it opens where the source is chosen (a shared
 * battery choice), as a button named by its text and then `label` (`SmartShunt, choose the …`).
 */
export function SourceLabel({
  name,
  onPress,
  label,
}: {
  name: string | undefined
  onPress?: () => void
  label?: string
}) {
  const { colors } = useTheme()
  const text = name ? (
    <Text numberOfLines={1} style={[styles.name, { color: colors.muted }]}>
      {name}
    </Text>
  ) : null
  if (!onPress) return text
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={name ? `${name}, ${label}` : label}
      hitSlop={12}
      onPress={onPress}
      style={styles.button}
    >
      {text}
      <ChevronRight size={14} color={colors.muted} />
    </Pressable>
  )
}

const styles = StyleSheet.create({
  name: { fontSize: 12, flexShrink: 1 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
})
