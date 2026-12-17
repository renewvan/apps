// `@renewvan/core/camera`: the cameras as a client lists them (hub ADR 0040), and where their
// pictures are. Video never travels on the bus: each app plays a camera's streams through the hub's
// same-origin go2rtc, `/go2rtc` (hub#270), behind the hub login.

import { isCompleteCamera, type RenewvanBusState } from '../types'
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
