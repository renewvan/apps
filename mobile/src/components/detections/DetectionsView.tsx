import { Download, Trash2 } from 'lucide-react-native'
import { useVideoPlayer, VideoView } from 'expo-video'
import { useRef, useState } from 'react'
import { Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native'
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable'
import {
  frigateClipPath,
  frigateSnapshotPath,
  frigateThumbnailPath,
  type FrigateEvent,
} from '@renewvan/core/camera'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { useHubMedia } from '@/components/cameras/useHubMedia'
import { confirm } from '@/components/native'
import { Empty, Group, SettingsScreen } from '@/components/settings/kit'
import { openSettings } from '@/components/settings/routes'
import { layout, radius, useTheme } from '@/theme'
import { deleteDetection, saveDetectionClip } from './detectionActions'
import { useDetection, useDetections, useFrigateAvailable, type Detections } from './useDetections'

const NO_HUB = "Detections need a sign-in to the van's hub."

const when = (seconds: number) => new Date(seconds * 1000).toLocaleString()

/** The camera's name where the bus knows it, else Frigate's id for it. */
function useCameraName(): (id: string) => string {
  const { cameras } = useLiveVan()
  return (id) => cameras.find((c) => c.id === id)?.name ?? id
}

/** Settings › Advanced › Detections: person Detections, newest first, more as you scroll (hub#297). */
export function DetectionsScreen() {
  const detections = useDetections()
  return (
    <SettingsScreen title="Detections" onEndReached={detections.loadMore}>
      <DetectionsList {...detections} />
    </SettingsScreen>
  )
}

/** The Alerts' Detections: the newest few, and the way to all of them; nothing without Frigate. */
export function RecentDetections() {
  if (!useFrigateAvailable()) return null
  return <RecentDetectionsList />
}

const RECENT = 3

function RecentDetectionsList() {
  const { colors } = useTheme()
  const detections = useDetections()
  return (
    <Group title="Detections">
      <DetectionsList
        {...detections}
        events={detections.events.slice(0, RECENT)}
        more={detections.more && detections.events.length === 0}
      />
      <Pressable accessibilityRole="link" onPress={() => openSettings('detections')}>
        <Text style={{ color: colors.foreground, fontSize: 14, textDecorationLine: 'underline' }}>
          All Detections
        </Text>
      </Pressable>
    </Group>
  )
}

function DetectionsList({ events, loading, error, more, remove }: Detections) {
  const hub = useHubMedia()
  const name = useCameraName()
  if (hub === null) return <Empty>{NO_HUB}</Empty>
  if (events.length === 0) {
    if (error) return <Empty>Detections could not be loaded.</Empty>
    return <Empty>{loading || more ? 'Loading…' : 'No person Detections yet.'}</Empty>
  }
  return (
    <>
      {events.map((event) => (
        <DetectionRow
          key={event.id}
          event={event}
          hub={hub}
          cameraName={name(event.camera)}
          onDeleted={() => remove(event.id)}
        />
      ))}
      {error ? <Empty>Could not load more. Scroll again to retry.</Empty> : null}
      {loading ? <Empty>Loading…</Empty> : null}
    </>
  )
}

/**
 * One Detection in the list: tap to open it, slide it away (or the trash button) to delete it in
 * Frigate, and the download button saves its clip to the phone.
 */
function DetectionRow({
  event,
  hub,
  cameraName,
  onDeleted,
}: {
  event: FrigateEvent
  hub: { origin: string; headers: Record<string, string> }
  cameraName: string
  onDeleted: () => void
}) {
  const { colors } = useTheme()
  const swipe = useRef<SwipeableMethods>(null)
  const [saving, setSaving] = useState(false)
  // Frigate has no clip to give while it still records, or when it kept none.
  const canDownload = event.end !== null && event.hasClip

  const askDelete = () =>
    confirm({
      title: 'Delete this Detection?',
      message: `${cameraName}, ${when(event.start)}. Its clip and snapshot are removed from the van's hub.`,
      action: 'Delete',
      destructive: true,
      onConfirm: () => {
        deleteDetection(hub.origin, event.id).then(onDeleted, () =>
          Alert.alert('Could not delete', 'The hub did not delete this Detection. Try again.'),
        )
      },
    })

  const download = () => {
    if (saving) return
    setSaving(true)
    saveDetectionClip(hub.origin, hub.headers, event.id)
      .then((result) =>
        result === 'saved'
          ? Alert.alert('Saved', 'The clip is in your phone’s video library.')
          : Alert.alert(
              'Permission needed',
              'Allow Renewvan to save videos in your phone’s settings.',
            ),
      )
      .catch(() => Alert.alert('Could not save', 'The clip could not be downloaded. Try again.'))
      .finally(() => setSaving(false))
  }

  return (
    <ReanimatedSwipeable
      ref={swipe}
      overshootRight={false}
      containerStyle={styles.swipe}
      renderRightActions={() => (
        <View style={[styles.swipeAction, { backgroundColor: colors.danger }]}>
          <Trash2 size={22} color={colors.dangerForeground} />
        </View>
      )}
      onSwipeableOpen={() => {
        // The row springs back; the dialog decides whether it goes.
        swipe.current?.close()
        askDelete()
      }}
    >
      <View
        style={[styles.row, { backgroundColor: colors.surface, borderColor: colors.separator }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${cameraName}, ${when(event.start)}`}
          android_ripple={{ color: colors.default }}
          onPress={() => openSettings('detection', event.id)}
          style={styles.open}
        >
          <Image
            source={{ uri: `${hub.origin}${frigateThumbnailPath(event.id)}`, headers: hub.headers }}
            testID="detection-thumbnail"
            resizeMode="cover"
            style={styles.thumb}
          />
          <View style={styles.text}>
            <Text numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>
              {cameraName}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 13 }}>{when(event.start)}</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Download clip"
          accessibilityState={{ disabled: !canDownload || saving }}
          disabled={!canDownload || saving}
          onPress={download}
          hitSlop={4}
          style={[styles.iconButton, { opacity: canDownload && !saving ? 1 : 0.4 }]}
        >
          <Download size={20} color={colors.foreground} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Delete Detection"
          onPress={askDelete}
          hitSlop={4}
          style={styles.iconButton}
        >
          <Trash2 size={20} color={colors.danger} />
        </Pressable>
      </View>
    </ReanimatedSwipeable>
  )
}

/** One Detection: its snapshot, then its clip once Frigate has finished it. */
export function DetectionView({ id }: { id: string }) {
  const hub = useHubMedia()
  const state = useDetection(id)
  const name = useCameraName()
  if (hub === null) return <Empty>{NO_HUB}</Empty>
  if (state.kind === 'loading') return <Empty>Loading…</Empty>
  if (state.kind === 'saving') return <Empty>Still being saved…</Empty>
  if (state.kind === 'error') return <Empty>Detection could not be loaded.</Empty>
  if (state.kind === 'gone') return <Gone />
  const { event } = state
  return (
    <>
      {event.hasSnapshot ? (
        <Image
          source={{ uri: `${hub.origin}${frigateSnapshotPath(id)}`, headers: hub.headers }}
          testID="detection-snapshot"
          resizeMode="contain"
          style={styles.media}
        />
      ) : null}
      <Clip event={event} origin={hub.origin} headers={hub.headers} />
      <Text style={{ fontSize: 14 }}>
        {name(event.camera)}, {when(event.start)}
      </Text>
    </>
  )
}

function Gone() {
  const { colors } = useTheme()
  return (
    <>
      <Empty>Detection no longer available.</Empty>
      <Pressable accessibilityRole="link" onPress={() => openSettings('detections')}>
        <Text style={{ color: colors.foreground, fontSize: 14, textDecorationLine: 'underline' }}>
          See all Detections
        </Text>
      </Pressable>
    </>
  )
}

/** The clip, muted to start; while Frigate still records, or with no clip, a line says so. */
function Clip({
  event,
  origin,
  headers,
}: {
  event: FrigateEvent
  origin: string
  headers: Record<string, string>
}) {
  if (event.end === null) return <Empty>Clip still recording.</Empty>
  if (!event.hasClip) return <Empty>No clip for this Detection.</Empty>
  return <ClipPlayer uri={`${origin}${frigateClipPath(event.id)}`} headers={headers} />
}

function ClipPlayer({ uri, headers }: { uri: string; headers: Record<string, string> }) {
  const player = useVideoPlayer({ uri, headers }, (p) => {
    p.muted = true
  })
  return <VideoView player={player} nativeControls style={styles.media} />
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    padding: 8,
    borderWidth: 1,
    borderRadius: radius['2xl'],
    overflow: 'hidden',
  },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  swipe: { borderRadius: radius['2xl'], overflow: 'hidden' },
  swipeAction: { width: 96, alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 96, aspectRatio: 16 / 9, borderRadius: radius.xl, backgroundColor: '#000' },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 16, fontWeight: '500' },
  media: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: layout.radius,
    backgroundColor: '#000',
  },
})
