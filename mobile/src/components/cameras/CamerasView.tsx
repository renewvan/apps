import { useMemo, useState } from 'react'
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { useEvent } from 'expo'
import { useVideoPlayer, VideoView, type VideoSource } from 'expo-video'
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  House,
  Volume2,
  VolumeX,
} from 'lucide-react-native'
import {
  cameraHlsPath,
  cameraMp4Path,
  cameraStillPath,
  type CameraPtz,
  type LiveCamera,
} from '@renewvan/core/camera'
import { useCommands } from '@/bus/commands'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { useNow } from '@/hooks/useNow'
import { useSession } from '@/session/SessionProvider'
import { Empty } from '@/components/settings/kit'
import { openSettings } from '@/components/settings/routes'
import { layout, radius, useTheme } from '@/theme'

/** A direct broker connection has no hub to play from. */
const NO_HUB = "Cameras need a sign-in to the van's hub."

/** How often the list fetches a fresh still: a glance at each camera; tap one for live. */
const STILL_REFRESH_MS = 30_000

/** One arrow press moves a pan/tilt camera this far, as on the kiosk. */
const PTZ_STEP_DEG = 15

/**
 * The hub's origin and the session to send it, for the native image and video players, which do
 * not share the app's cookie store. Only ever sent to that origin; null without a hub sign-in.
 */
function useHubMedia(): { origin: string; headers: Record<string, string> } | null {
  const { connection } = useSession()
  const origin = connection?.target.kind === 'hub' ? connection.target.origin : null
  const cookie = connection?.cookie
  return useMemo(() => {
    if (origin === null) return null
    const headers: Record<string, string> = cookie ? { Cookie: cookie } : {}
    return { origin, headers }
  }, [origin, cookie])
}

/** What covers a camera that cannot show a picture; null when it may. */
function unavailableText(camera: LiveCamera): string | null {
  if (camera.reachable === null) return 'Driver offline'
  return camera.reachable ? null : 'Not reachable'
}

/** The camera's name, and what is wrong with it, over its picture. */
function Caption({ camera }: { camera: LiveCamera }) {
  const problem = unavailableText(camera)
  return (
    <>
      {problem ? (
        <View style={[StyleSheet.absoluteFill, styles.notice]}>
          <Text style={styles.noticeText}>{problem}</Text>
        </View>
      ) : null}
      <Text style={styles.name}>{camera.name}</Text>
    </>
  )
}

/**
 * Settings › Advanced › Cameras: a still of each camera, refreshed every half minute, so nothing
 * plays until one is opened (hub#225).
 */
export function CamerasView() {
  const { cameras } = useLiveVan()
  const hub = useHubMedia()
  const now = useNow(STILL_REFRESH_MS).getTime()
  if (hub === null) return <Empty>{NO_HUB}</Empty>
  if (cameras.length === 0) return <Empty>No cameras yet.</Empty>
  return cameras.map((camera) => (
    <Pressable
      key={camera.id}
      accessibilityRole="button"
      accessibilityLabel={[camera.name, unavailableText(camera)].filter(Boolean).join(', ')}
      onPress={() => openSettings('camera', camera.id)}
      style={styles.tile}
    >
      {camera.reachable ? (
        <Image
          // A new URL per refresh: go2rtc serves a fresh frame for each request.
          source={{
            uri: `${hub.origin}${cameraStillPath(camera.streamSub)}&t=${now}`,
            headers: hub.headers,
          }}
          testID="camera-still"
          fadeDuration={0}
          resizeMode="contain"
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      <Caption camera={camera} />
    </Pressable>
  ))
}

/**
 * Where the native player plays a camera live. Android's player holds HLS a few segments behind the
 * live edge, seconds late against the kiosk's WebRTC, so it plays go2rtc's endless MP4 from a small
 * buffer instead. iOS keeps HLS: AVPlayer does not play an endless MP4.
 */
function liveSource(origin: string, stream: string, headers: Record<string, string>): VideoSource {
  return Platform.OS === 'android'
    ? { uri: `${origin}${cameraMp4Path(stream)}`, headers, contentType: 'progressive' }
    : { uri: `${origin}${cameraHlsPath(stream)}`, headers, contentType: 'hls' }
}

/** One camera, live: its main stream in the native player. */
export function CameraLiveView({ id }: { id: string }) {
  const camera = useLiveVan().cameras.find((c) => c.id === id)
  const hub = useHubMedia()
  if (hub === null) return <Empty>{NO_HUB}</Empty>
  if (camera === undefined) return <Empty>This camera is not on the bus.</Empty>
  return (
    <>
      <View style={styles.tile}>
        <LivePlayer
          origin={hub.origin}
          stream={camera.streamMain}
          headers={hub.headers}
          name={camera.name}
        />
        <Caption camera={camera} />
      </View>
      {camera.ptz && camera.reachable ? <PtzPad camera={camera} ptz={camera.ptz} /> : null}
    </>
  )
}

/**
 * Arrows and Home under a pan/tilt camera's picture, as on the kiosk (hub#296). Each arrow asks for
 * the read-back position plus one step (absolute, never relative: hub#269). Right pans up the scale
 * and up tilts up it, as the GP5 is mounted.
 */
function PtzPad({ camera, ptz }: { camera: LiveCamera; ptz: CameraPtz }) {
  const { colors } = useTheme()
  const { setCameraPan, setCameraTilt, homeCamera } = useCommands()
  const clamp = (deg: number, max: number) => Math.min(Math.max(deg, 0), max)
  const pan = (dir: 1 | -1) => clamp(ptz.pan + dir * PTZ_STEP_DEG, ptz.panMax)
  const tilt = (dir: 1 | -1) => clamp(ptz.tilt + dir * PTZ_STEP_DEG, ptz.tiltMax)
  const pad = (label: string, Icon: typeof House, onPress: () => void, disabled = false) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      android_ripple={{ color: colors.default }}
      onPress={onPress}
      style={[styles.ptzButton, { borderColor: colors.border, opacity: disabled ? 0.4 : 1 }]}
    >
      <Icon size={22} color={colors.foreground} />
    </Pressable>
  )
  const arrow = (
    label: string,
    Icon: typeof House,
    target: number,
    at: number,
    send: typeof setCameraPan,
  ) => pad(label, Icon, () => send(camera.id, target), target === at)
  return (
    <View accessibilityLabel={`Move ${camera.name}`} style={styles.ptz}>
      {arrow('Tilt up', ChevronUp, tilt(1), ptz.tilt, setCameraTilt)}
      <View style={styles.ptzRow}>
        {arrow('Pan left', ChevronLeft, pan(-1), ptz.pan, setCameraPan)}
        {pad('Home', House, () => homeCamera(camera.id))}
        {arrow('Pan right', ChevronRight, pan(1), ptz.pan, setCameraPan)}
      </View>
      {arrow('Tilt down', ChevronDown, tilt(-1), ptz.tilt, setCameraTilt)}
    </View>
  )
}

/**
 * The native player, opened muted. A speaker toggle over the picture unmutes it once the stream
 * turns out to have sound (hub#292); only one camera is ever open, so only one plays sound.
 */
function LivePlayer({
  origin,
  stream,
  headers,
  name,
}: {
  origin: string
  stream: string
  headers: Record<string, string>
  name: string
}) {
  const source = useMemo(() => liveSource(origin, stream, headers), [origin, stream, headers])
  const player = useVideoPlayer(source, (p) => {
    p.muted = true
    if (Platform.OS === 'android') {
      // Start on half a second of video and keep about one ahead: live, not smooth.
      // shortcut: a progressive stream never skips ahead, so each stall adds its length to the delay
      // until the view is reopened; seek to the buffered end if that shows up on a weak link.
      p.bufferOptions = { preferredForwardBufferDuration: 1, minBufferForPlayback: 0.5 }
    }
    p.play()
  })
  const { availableAudioTracks } = useEvent(player, 'availableAudioTracksChange', {
    availableAudioTracks: player.availableAudioTracks,
  })
  const [muted, setMuted] = useState(true)
  const toggleSound = () => {
    player.muted = !muted
    setMuted(!muted)
  }
  return (
    <>
      <VideoView
        player={player}
        nativeControls={false}
        contentFit="contain"
        style={StyleSheet.absoluteFill}
      />
      {availableAudioTracks.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={muted ? `Unmute ${name}` : `Mute ${name}`}
          onPress={toggleSound}
          hitSlop={8}
          style={styles.sound}
        >
          {muted ? <VolumeX size={22} color="#fff" /> : <Volume2 size={22} color="#fff" />}
        </Pressable>
      ) : null}
    </>
  )
}

const styles = StyleSheet.create({
  tile: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: layout.radius,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginBottom: layout.gap,
  },
  notice: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  noticeText: { color: '#fff', fontSize: 16, fontWeight: '600' },
  name: {
    position: 'absolute',
    left: 12,
    bottom: 12,
    color: '#fff',
    fontSize: 14,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.xl,
    overflow: 'hidden',
  },
  sound: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: radius['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  ptz: { alignItems: 'center', gap: layout.gap, marginTop: layout.gap },
  ptzRow: { flexDirection: 'row', gap: layout.gap },
  ptzButton: {
    width: 56,
    height: 56,
    borderWidth: 1,
    borderRadius: radius['3xl'],
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
