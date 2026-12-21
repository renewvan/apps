import { router } from 'expo-router'
import {
  Bluetooth,
  Droplet,
  Map as MapIcon,
  Move3d,
  Thermometer,
  UserRound,
  Video,
  type LucideIcon,
} from 'lucide-react-native'
import { Fragment, useEffect } from 'react'
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native'
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated'
import { useFrigateAvailable } from '@/components/detections/useDetections'
import { openSettings } from '@/components/settings/routes'
import { alpha, radius, useTheme } from '@/theme'

interface MoreItem {
  key: string
  label: string
  icon: LucideIcon
  open: () => void
}

/**
 * What the More tab holds (ADR 0012), one group per context: the van's own readings, its
 * security, where it is, and what works without the hub.
 */
function useMoreGroups(): MoreItem[][] {
  const frigate = useFrigateAvailable()
  const groups: (MoreItem | false)[][] = [
    [
      { key: 'tanks', label: 'Tanks', icon: Droplet, open: () => router.push('/tanks') },
      {
        key: 'temperature',
        label: 'Temperature',
        icon: Thermometer,
        open: () => router.push('/temperature'),
      },
      { key: 'tilt', label: 'Tilt', icon: Move3d, open: () => router.push('/tilt') },
    ],
    [
      { key: 'cameras', label: 'Cameras', icon: Video, open: () => openSettings('cameras') },
      frigate && {
        key: 'detections',
        label: 'Detections',
        icon: UserRound,
        open: () => openSettings('detections'),
      },
    ],
    [{ key: 'map', label: 'Map', icon: MapIcon, open: () => openSettings('map') }],
    [
      {
        key: 'direct-control',
        label: 'Direct control',
        icon: Bluetooth,
        open: () => openSettings('direct-control'),
      },
    ],
  ]
  return groups.map((group) => group.filter((item): item is MoreItem => item !== false))
}

/**
 * The More tab's menu (ADR 0012): a popup in the bottom-right corner over the More tab, like
 * Chrome's overflow menu. One line per screen, a divider between contexts. The tab bar stays
 * tappable beside it; a tap outside or Back closes it.
 */
export function MoreMenu({
  isOpen,
  onClose,
  tabBar,
}: {
  isOpen: boolean
  onClose: () => void
  /** The tab bar's height (`useTabBarHeight`): where the menu's overlay stops. */
  tabBar: number
}) {
  const { colors } = useTheme()
  const groups = useMoreGroups()
  useEffect(() => {
    if (!isOpen) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose()
      return true
    })
    return () => sub.remove()
  }, [isOpen, onClose])
  if (!isOpen) return null
  return (
    <View style={[StyleSheet.absoluteFill, { bottom: tabBar }]}>
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onClose}
        accessibilityLabel="Close menu"
      />
      <Animated.View
        accessibilityRole="menu"
        entering={FadeIn.duration(120)}
        exiting={FadeOut.duration(90)}
        style={[styles.menu, { backgroundColor: colors.surfaceSecondary }]}
      >
        {groups.map((items, index) => (
          <Fragment key={items[0].key}>
            {index > 0 ? (
              <View style={[styles.divider, { backgroundColor: alpha(colors.muted, 0.35) }]} />
            ) : null}
            {items.map((item) => (
              <Pressable
                key={item.key}
                accessibilityRole="menuitem"
                android_ripple={{ color: colors.separator }}
                style={styles.item}
                onPress={() => {
                  onClose()
                  item.open()
                }}
              >
                <item.icon size={24} color={colors.foreground} />
                <Text style={[styles.label, { color: colors.foreground }]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </Fragment>
        ))}
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    right: 12,
    // Overlaps the bar's top edge, as Chrome's menu does.
    bottom: -8,
    minWidth: 264,
    maxWidth: 336,
    paddingVertical: 10,
    borderRadius: radius['3xl'],
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  item: { flexDirection: 'row', alignItems: 'center', gap: 19, height: 58, paddingHorizontal: 19 },
  label: { fontSize: 16 },
  divider: { height: 1, marginVertical: 10, marginHorizontal: 19 },
})
