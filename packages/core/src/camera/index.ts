// `@renewvan/core/camera`: the cameras as a client lists them (hub ADR 0040), and where their
// pictures are. Video never travels on the bus: each app plays a camera's streams through the hub's
// same-origin go2rtc, `/go2rtc` (hub#270), behind the hub login.

import { isCompleteCamera, type Camera, type RenewvanBusState } from '../types'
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
    }))
}

/** A Driver's cameras as its Publishes row lists them: their names, or ids where unnamed. */
export function cameraNames(cameras: RenewvanBusState['cameras'], ids: readonly string[]): string {
  return ids.map((id) => cameras[id]?.name ?? id).join(', ')
}

/** The hub's go2rtc, same-origin. */
export const GO2RTC_PATH = '/go2rtc'

const src = (stream: string) => `?src=${encodeURIComponent(stream)}`

/** A still of the stream, fresh on every request. */
export const cameraStillPath = (stream: string) => `${GO2RTC_PATH}/api/frame.jpeg${src(stream)}`

/** go2rtc's player WebSocket for the stream (WebRTC signalling or MSE). */
export const cameraWsPath = (stream: string) => `${GO2RTC_PATH}/api/ws${src(stream)}`

/** The stream as HLS, for a native player. */
export const cameraHlsPath = (stream: string) => `${GO2RTC_PATH}/api/stream.m3u8${src(stream)}`

/**
 * The stream as one endless fragmented MP4, for a native player that plays it progressively. Its
 * audio is the camera's G.711 repackaged as FLAC by go2rtc itself (`mp4=flac`, no ffmpeg): MP4 has
 * no G.711 a player takes (hub#292).
 */
export const cameraMp4Path = (stream: string) =>
  `${GO2RTC_PATH}/api/stream.mp4${src(stream)}&mp4=flac`
