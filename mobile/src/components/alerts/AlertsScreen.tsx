import { useFocusEffect } from 'expo-router'
import { Bell, Circle, CircleAlert, CircleCheck, Trash2, TriangleAlert } from 'lucide-react-native'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Alert, BackHandler, Pressable, StyleSheet, Text, View } from 'react-native'
import ReanimatedSwipeable from 'react-native-gesture-handler/ReanimatedSwipeable'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { FrigateEvent } from '@renewvan/core/camera'
import { useAlerts } from '@/alerts/AlertsProvider'
import type { AlertEntry } from '@/alerts/alertLog'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { HeaderTextButton } from '@/components/AppHeader'
import { useHubMedia } from '@/components/cameras/useHubMedia'
import { deleteDetection } from '@/components/detections/detectionActions'
import { DetectionRow, useCameraName } from '@/components/detections/DetectionsView'
import {
  useDetections,
  useFrigateAvailable,
  type Detections,
} from '@/components/detections/useDetections'
import { confirm, NativeButton } from '@/components/native'
import { SettingsScreen } from '@/components/settings/kit'
import { Chip, EmptyState, tabular } from '@/components/ui'
import { alpha, layout, radius, useTheme } from '@/theme'

/** One row of the Alerts list: an alert from the log, or a person Detection from Frigate. */
export type AlertsItem =
  | { key: string; at: number; kind: 'alert'; entry: AlertEntry }
  | { key: string; at: number; kind: 'detection'; event: FrigateEvent }

/**
 * The alerts and the Detections loaded so far, newest first. While older Detections are still to
 * load, an alert older than the oldest one loaded waits: it would sit above Detections not yet in.
 */
export function alertsItems(
  entries: AlertEntry[],
  detections: Pick<Detections, 'events' | 'more'> | null,
): AlertsItem[] {
  const events = detections?.events ?? []
  const oldest = events.at(-1)?.start
  const cutoff = detections?.more && oldest !== undefined ? oldest * 1000 : -Infinity
  return [
    ...entries
      .filter((entry) => entry.createdAt >= cutoff)
      .map((entry) => ({
        key: `a:${entry.id}`,
        at: entry.createdAt,
        kind: 'alert' as const,
        entry,
      })),
    ...events.map((event) => ({
      key: `d:${event.id}`,
      at: event.start * 1000,
      kind: 'detection' as const,
      event,
    })),
  ].sort((a, b) => b.at - a.at)
}

function formatTimestamp(ms: number): string {
  const date = new Date(ms)
  const day = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  const time = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  return `${day}, ${time}`
}

function AlertRow({
  entry,
  onRemove,
  selecting,
}: {
  entry: AlertEntry
  onRemove: () => void
  selecting: boolean
}) {
  const { colors } = useTheme()
  const resolved = entry.resolvedAt !== undefined
  const tone = entry.type === 'error' ? 'danger' : 'warning'
  const color = colors[tone]
  const Icon = entry.type === 'error' ? CircleAlert : TriangleAlert
  // Slide an alert away to delete it; Select deletes several, and is the way for screen readers.
  return (
    <ReanimatedSwipeable
      enabled={!selecting}
      overshootRight={false}
      containerStyle={styles.swipe}
      renderRightActions={() => (
        <View style={[styles.action, { backgroundColor: colors.danger }]}>
          <Trash2 size={22} color={colors.dangerForeground} />
        </View>
      )}
      onSwipeableOpen={onRemove}
    >
      <View
        style={[
          styles.row,
          {
            backgroundColor: colors.surface,
            borderColor: alpha(color, 0.4),
            opacity: resolved ? 0.7 : 1,
          },
        ]}
      >
        <Icon size={20} color={color} style={styles.icon} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: colors.foreground }]}>{entry.title}</Text>
          <Text style={[styles.description, { color: colors.muted }]}>{entry.description}</Text>
          <View style={styles.meta}>
            <Text style={[styles.time, { color: colors.muted }, tabular]}>
              {formatTimestamp(entry.createdAt)}
            </Text>
            <Chip label={resolved ? 'Resolved' : 'Active'} tone={resolved ? 'success' : tone} />
          </View>
        </View>
      </View>
    </ReanimatedSwipeable>
  )
}

/** A row while selecting: a tap toggles it; the row inside takes no touches. */
function SelectRow({
  label,
  selected,
  onToggle,
  children,
}: {
  label: string
  selected: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const { colors } = useTheme()
  const Mark = selected ? CircleCheck : Circle
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected }}
      onPress={onToggle}
      style={styles.select}
    >
      <Mark size={24} color={selected ? colors.accent : colors.muted} />
      <View style={styles.text} pointerEvents="none">
        {children}
      </View>
    </Pressable>
  )
}

/**
 * The Alerts screen: the alert log and the person Detections in one list, newest first, more
 * Detections as it is scrolled. Slide a row away to delete it, or Select several and Delete them.
 * Deleting an open alert only hides it (it stays quiet until its condition clears); deleting a
 * Detection removes it from the hub for every phone, so only that asks first.
 */
export function AlertsScreen() {
  const { markDetectionsSeen } = useAlerts()
  const { cameras } = useLiveVan()
  const frigate = useFrigateAvailable()
  // `null`: not selecting. Kept out here, so a reload of the Detections keeps the selection.
  const [selected, setSelected] = useState<Set<string> | null>(null)
  // Seen on arrival, and again on leaving: one that came in while it was open was seen here.
  useFocusEffect(
    useCallback(() => {
      markDetectionsSeen()
      return markDetectionsSeen
    }, [markDetectionsSeen]),
  )
  // Android's back leaves Select before it leaves the screen.
  useEffect(() => {
    if (selected === null) return
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelected(null)
      return true
    })
    return () => sub.remove()
  }, [selected])
  // A new Detection on the bus reloads the list, so it shows without leaving the screen; not
  // while selecting, so the rows do not move under the finger.
  const newest = Math.max(0, ...cameras.map((c) => c.lastDetectionAt ?? 0))
  const [shown, setShown] = useState(newest)
  if (selected === null && shown !== newest) setShown(newest)
  const props = { selected, setSelected }
  return frigate ? (
    <WithDetections key={shown} {...props} />
  ) : (
    <AlertsList detections={null} {...props} />
  )
}

interface ListProps {
  selected: Set<string> | null
  setSelected: (next: Set<string> | null) => void
}

function WithDetections(props: ListProps) {
  return <AlertsList detections={useDetections()} {...props} />
}

function AlertsList({
  detections,
  selected,
  setSelected,
}: ListProps & { detections: Detections | null }) {
  const { colors } = useTheme()
  const { entries, remove } = useAlerts()
  const insets = useSafeAreaInsets()
  const hub = useHubMedia()
  const name = useCameraName()
  // No hub session, no thumbnails: the alerts alone.
  const loaded = hub === null ? null : detections
  const items = alertsItems(entries, loaded)
  const selecting = selected !== null
  // Only rows still listed count: one deleted meanwhile drops out of the selection.
  const chosen = items.filter((item) => selected?.has(item.key))
  const allChosen = items.length > 0 && chosen.length === items.length

  const toggle = (key: string) => {
    const next = new Set(selected)
    if (!next.delete(key)) next.add(key)
    setSelected(next)
  }

  const deleteChosen = () => {
    const events = chosen.flatMap((item) => (item.kind === 'detection' ? [item.event] : []))
    const run = () => {
      for (const item of chosen) if (item.kind === 'alert') remove(item.entry.id)
      setSelected(null)
      if (hub === null || events.length === 0) return
      void Promise.allSettled(
        events.map((e) => deleteDetection(hub.origin, e.id).then(() => loaded?.remove(e.id))),
      ).then((results) => {
        const failed = results.filter((r) => r.status === 'rejected').length
        if (failed > 0) {
          Alert.alert(
            'Could not delete',
            `The hub did not delete ${failed === 1 ? '1 Detection' : `${failed} Detections`}. Try again.`,
          )
        }
      })
    }
    if (events.length === 0) return run()
    const many = events.length === 1 ? 'this Detection' : `${events.length} Detections`
    confirm({
      title: `Delete ${many} from the hub?`,
      message: 'Their clips and snapshots are removed for every phone.',
      action: 'Delete',
      destructive: true,
      onConfirm: run,
    })
  }

  const headerRight = () =>
    selecting ? (
      <View style={styles.headerActions}>
        <HeaderTextButton
          label={allChosen ? 'Select none' : 'Select all'}
          onPress={() => setSelected(new Set(allChosen ? [] : items.map((i) => i.key)))}
        />
        <HeaderTextButton label="Cancel" onPress={() => setSelected(null)} />
      </View>
    ) : items.length > 0 ? (
      <HeaderTextButton label="Select" onPress={() => setSelected(new Set())} />
    ) : null

  const footer = selecting ? (
    <View
      style={[
        styles.footer,
        {
          backgroundColor: colors.surface,
          borderColor: colors.separator,
          paddingBottom: layout.gutter + insets.bottom,
        },
      ]}
    >
      <NativeButton
        label={chosen.length > 0 ? `Delete (${chosen.length})` : 'Delete'}
        variant="danger"
        disabled={chosen.length === 0}
        onPress={deleteChosen}
      />
    </View>
  ) : null

  const row = (item: AlertsItem) =>
    item.kind === 'alert' ? (
      <AlertRow entry={item.entry} selecting={selecting} onRemove={() => remove(item.entry.id)} />
    ) : hub === null ? null : (
      <DetectionRow
        event={item.event}
        hub={hub}
        cameraName={name(item.event.camera)}
        selecting={selecting}
        onDeleted={() => loaded?.remove(item.event.id)}
      />
    )

  return (
    <SettingsScreen
      title={selecting ? `${chosen.length} selected` : 'Alerts'}
      headerRight={headerRight}
      footer={footer}
      onEndReached={loaded?.loadMore}
    >
      {items.length === 0 ? (
        <EmptyState
          icon={<Bell size={28} color={colors.muted} />}
          title="Well done, no active alerts!"
          detail="Alerts and camera Detections will appear here."
        />
      ) : (
        items.map((item) =>
          selecting ? (
            <SelectRow
              key={item.key}
              label={item.kind === 'alert' ? item.entry.title : name(item.event.camera)}
              selected={selected.has(item.key)}
              onToggle={() => toggle(item.key)}
            >
              {row(item)}
            </SelectRow>
          ) : (
            <View key={item.key}>{row(item)}</View>
          ),
        )
      )}
      {loaded?.error ? (
        <Text style={[styles.description, { color: colors.muted }]}>
          Detections could not be loaded. Scroll again to retry.
        </Text>
      ) : null}
    </SettingsScreen>
  )
}

const styles = StyleSheet.create({
  swipe: { borderRadius: radius['2xl'], overflow: 'hidden' },
  action: { width: 96, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderWidth: 1,
    borderRadius: radius['2xl'],
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  icon: { marginTop: 2 },
  text: { flex: 1, gap: 4 },
  title: { fontSize: 15, fontWeight: '500' },
  description: { fontSize: 14 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  time: { fontSize: 12, fontWeight: '600' },
  select: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  footer: {
    paddingHorizontal: layout.gutter,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
})
