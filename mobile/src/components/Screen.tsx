import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useIsFocused } from 'expo-router'
import { RefreshControl, StyleSheet, View } from 'react-native'
import Animated, { useAnimatedRef, type AnimatedRef } from 'react-native-reanimated'
import { Freeze } from 'react-freeze'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import { useHubUnreachable } from '@/bus/useHubUnreachable'
import { layout, useTheme } from '@/theme'

/** The longest the refresh spinner turns while the van stays out of reach. */
const REFRESH_MAX_MS = 5000

/** Holds the page still while a control inside it follows the finger (the heater dial). */
export interface ScrollLock {
  lock: () => void
  unlock: () => void
}

const NO_LOCK: ScrollLock = { lock: () => {}, unlock: () => {} }
export const ScrollLockContext = createContext<ScrollLock>(NO_LOCK)

export function useScrollLock(): ScrollLock {
  return useContext(ScrollLockContext)
}

const ScrollRefContext = createContext<AnimatedRef<Animated.ScrollView> | null>(null)

/** The page's scroll view, for a list inside it that scrolls the page while dragging (Home's widgets). */
export function useScreenScrollRef(): AnimatedRef<Animated.ScrollView> | null {
  return useContext(ScrollRefContext)
}

/**
 * One tab's frame: the page's cards stacked in a scrolling column (the dashboard's phone layout).
 * The tab bar sits below it. Out of reach of the hub, the page greys out (its values may be stale)
 * and `UnreachableSheet` comes up over the tabs; nothing moves, unlike a banner.
 */
export function Screen({ children }: { children: ReactNode }) {
  const { colors } = useTheme()
  // A tab out of sight (another tab, or Settings over it) keeps its last frame and stops
  // re-rendering: every bus flush changes the van's state, and re-rendering all five tabs for each
  // one kept the JS thread busy and the screen in front slow to respond. It catches up when shown.
  const focused = useIsFocused()
  const scroll = useAnimatedRef<Animated.ScrollView>()
  // Set on the native view directly: Android's scroll view takes a vertical drag over within a few
  // pixels, sooner than a state update could reach it.
  const scrollLock = useMemo<ScrollLock>(
    () => ({
      lock: () => scroll.current?.setNativeProps({ scrollEnabled: false }),
      unlock: () => scroll.current?.setNativeProps({ scrollEnabled: true }),
    }),
    [scroll],
  )
  // Pull to refresh redials the bus; the spinner stops once it is connected again.
  const { status, reconnect } = useRenewvanBus()
  const unreachable = useHubUnreachable()
  const [refreshing, setRefreshing] = useState(false)
  if (refreshing && status === 'connected') setRefreshing(false)
  useEffect(() => {
    if (!refreshing) return
    const timer = setTimeout(() => setRefreshing(false), REFRESH_MAX_MS)
    return () => clearTimeout(timer)
  }, [refreshing])
  const onRefresh = () => {
    setRefreshing(true)
    reconnect()
  }
  return (
    <View style={[styles.page, { backgroundColor: colors.background }]}>
      <Animated.ScrollView
        ref={scroll}
        contentContainerStyle={[styles.content, unreachable && styles.stale]}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.muted}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <Freeze freeze={!focused}>
          <ScrollRefContext.Provider value={scroll}>
            <ScrollLockContext.Provider value={scrollLock}>{children}</ScrollLockContext.Provider>
          </ScrollRefContext.Provider>
        </Freeze>
      </Animated.ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingTop: layout.gap,
    paddingBottom: layout.gutter,
    gap: layout.gap,
  },
  stale: { opacity: 0.5 },
})
