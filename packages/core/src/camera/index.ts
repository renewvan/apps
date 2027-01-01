// `@renewvan/core/camera`: the cameras as a client lists them (hub ADR 0040), and where their
// pictures are. Video never travels on the bus: each app plays a camera's streams through the hub's
// same-origin go2rtc, `/go2rtc` (hub#270), behind the hub login.

import {
  isCompleteCamera,
  type Camera,
  type CameraDetection,
  type RenewvanBusState,
  type StreamFormat,
} from '../types'
import { compareInstanceIds } from '../power'

/** One camera on screen. */
export interface LiveCamera {
  id: string
  /** Its name, or its id when its Driver publishes none. */
  name: string
  streamMain: string
  streamSub: string
  /** Whether the camera answers; null while its Driver is offline, whose last word is stale. */
  reachable: boolean | null
  /** Pan/tilt, in whole degrees as read back from the camera; null when it can't be moved. */
  ptz: CameraPtz | null
  /** When its last person Detection started (ms), or null: the phone's "unseen Detection" dot. */
  lastDetectionAt: number | null
}

export interface CameraPtz {
  pan: number
  tilt: number
  panMax: number
  tiltMax: number
}

function cameraPtz(c: Camera): CameraPtz | null {
  const { pan_deg: pan, tilt_deg: tilt, pan_max_deg: panMax, tilt_max_deg: tiltMax } = c
  if (pan === undefined || tilt === undefined || panMax === undefined || tiltMax === undefined) {
    return null
  }
  return { pan, tilt, panMax, tiltMax }
}

/** The complete cameras in id order. */
export function liveCameras(state: Pick<RenewvanBusState, 'cameras' | 'drivers'>): LiveCamera[] {
  return Object.entries(state.cameras)
    .flatMap(([id, c]) => (isCompleteCamera(c) ? [{ id, c }] : []))
    .sort((a, b) => compareInstanceIds(a.id, b.id))
    .map(({ id, c }) => ({
      id,
      name: c.name ?? id,
      streamMain: c.stream_main,
      streamSub: c.stream_sub,
      reachable: state.drivers[c.driver]?.health === 'offline' ? null : c.reachable,
      ptz: cameraPtz(c),
      lastDetectionAt: c.last_detection ? Date.parse(c.last_detection.started_at) || null : null,
    }))
}

// go2rtc's codec names as people read them.
const CODEC_WORDS: Record<string, string> = {
  H264: 'H.264',
  H265: 'H.265',
  PCMU: 'G.711',
  PCMA: 'G.711',
  OPUS: 'Opus',
}
const codecWord = (codec: string) => CODEC_WORDS[codec] ?? codec

/** "1080p · 15 fps · H.264 · G.711 audio"; "—" when unknown (the camera isn't reachable). */
export function streamFormatText(format: StreamFormat | undefined): string {
  if (format === undefined) return '—'
  return [
    `${format.height}p`,
    format.fps === undefined ? null : `${format.fps} fps`,
    codecWord(format.video),
    format.audio === null ? 'no audio' : `${codecWord(format.audio)} audio`,
  ]
    .filter((part) => part !== null)
    .join(' · ')
}

/** When the last Detection started, in the device's locale, and whether it is still going on. */
export function detectionText(detection: CameraDetection | undefined): string {
  if (detection === undefined) return 'None yet'
  const when = new Date(detection.started_at).toLocaleString()
  return detection.ended_at === null ? `${when} · ongoing` : when
}

/** A camera's Status on its device page: its own `reachable`, unknown while its Driver is offline. */
export function cameraStatus(
  camera: Partial<Camera> | undefined,
  driverOffline: boolean,
): { text: string; tone: 'ok' | 'offline' | 'unknown' } {
  if (driverOffline) return { text: 'Driver offline', tone: 'offline' }
  if (camera?.reachable === undefined) return { text: 'Unknown', tone: 'unknown' }
  return camera.reachable
    ? { text: 'Reachable', tone: 'ok' }
    : { text: 'Not reachable', tone: 'offline' }
}

/**
 * The rows of a camera's device page under its Status (hub#312), in order. Pan/tilt shows only on
 * a camera that can move, person detection only with Frigate.
 */
export function cameraDetails(camera: Partial<Camera>): { label: string; value: string }[] {
  const rows = [
    { label: 'IP address', value: camera.ip ?? '—' },
    { label: 'Model', value: camera.model ?? '—' },
    { label: 'Main stream', value: streamFormatText(camera.stream_main_format) },
    { label: 'Sub stream', value: streamFormatText(camera.stream_sub_format) },
  ]
  const { pan_deg: pan, tilt_deg: tilt, pan_max_deg: panMax, tilt_max_deg: tiltMax } = camera
  if (pan !== undefined && tilt !== undefined && panMax !== undefined && tiltMax !== undefined) {
    rows.push({
      label: 'Pan/tilt',
      value: `Pan ${pan}° of ${panMax}° · Tilt ${tilt}° of ${tiltMax}°`,
    })
  }
  if (camera.detecting !== undefined) {
    rows.push({ label: 'Person detection', value: camera.detecting ? 'On' : 'Off' })
  }
  if (camera.detecting !== undefined || camera.last_detection !== undefined) {
    rows.push({ label: 'Last Detection', value: detectionText(camera.last_detection) })
  }
  return rows
}

/** The hub's go2rtc, same-origin. */
export const GO2RTC_PATH = '/go2rtc'

const src = (stream: string) => `?src=${encodeURIComponent(stream)}`

/** A still of the stream, fresh on every request. */
export const cameraStillPath = (stream: string) => `${GO2RTC_PATH}/api/frame.jpeg${src(stream)}`

/** go2rtc's player WebSocket for the stream (WebRTC signalling or MSE). */
export const cameraWsPath = (stream: string) => `${GO2RTC_PATH}/api/ws${src(stream)}`

/** The hub's Frigate, same-origin behind the hub login (hub#234). */
export const FRIGATE_PATH = '/frigate'

/** Frigate's `/api/version` answers a bare version such as `0.18.4-e078001`. */
export const isFrigateVersion = (text: string) => /^\d+\.\d+/.test(text.trim())

export const FRIGATE_VERSION_PATH = `${FRIGATE_PATH}/api/version`

/** A person Detection as Frigate's events API lists it. */
export interface FrigateEvent {
  id: string
  camera: string
  /** Seconds since the epoch. */
  start: number
  /** Null while Frigate is still recording it. */
  end: number | null
  hasClip: boolean
  hasSnapshot: boolean
}

/** One page of person events, newest first; `before` is the oldest `start` of the page above. */
export function frigateEventsPath(limit: number, before?: number): string {
  const q = `labels=person&include_thumbnails=0&limit=${limit}`
  return `${FRIGATE_PATH}/api/events?${q}${before === undefined ? '' : `&before=${before}`}`
}

/** When an event started (seconds since the epoch): Frigate's ids lead with it (`1797858067.18-ab`). */
export function frigateEventStart(id: string): number | null {
  const start = Number.parseFloat(id)
  return Number.isFinite(start) ? start : null
}

export const frigateEventPath = (id: string) =>
  `${FRIGATE_PATH}/api/events/${encodeURIComponent(id)}`
export const frigateThumbnailPath = (id: string) => `${frigateEventPath(id)}/thumbnail.jpg`
export const frigateSnapshotPath = (id: string) => `${frigateEventPath(id)}/snapshot.jpg`
// Frigate pads 0 s by default, and the 2 fps detect stream flags a passer-by as they leave: keep the 10 s before.
export const frigateClipPath = (id: string) => `${frigateEventPath(id)}/clip.mp4?padding=10`
/**
 * A finished event as Frigate's HLS stream, with the clip's 10 s lead, to play in-app: clip.mp4 is
 * streamed as ffmpeg writes it (no length, no Range), so a player cannot seek in it.
 */
export const frigateVodPath = (camera: string, start: number, end: number) =>
  `${FRIGATE_PATH}/vod/${encodeURIComponent(camera)}/start/${start - 10}/end/${end}/master.m3u8`

/** One event from Frigate's JSON, or undefined when it is not one (a stray or changed payload). */
export function parseFrigateEvent(raw: unknown): FrigateEvent | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined
  const e = raw as Record<string, unknown>
  if (typeof e.id !== 'string' || typeof e.camera !== 'string') return undefined
  if (typeof e.start_time !== 'number') return undefined
  return {
    id: e.id,
    camera: e.camera,
    start: e.start_time,
    end: typeof e.end_time === 'number' ? e.end_time : null,
    hasClip: e.has_clip === true,
    hasSnapshot: e.has_snapshot === true,
  }
}

export function parseFrigateEvents(raw: unknown): FrigateEvent[] {
  return Array.isArray(raw) ? raw.flatMap((e) => parseFrigateEvent(e) ?? []) : []
}
