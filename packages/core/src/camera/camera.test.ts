import { describe, expect, it } from 'vite-plus/test'
import { emptyBusData, reduceBusMessage } from '../index'
import {
  cameraDetails,
  cameraStatus,
  detectionText,
  streamFormatText,
  cameraStillPath,
  frigateClipPath,
  frigateEventsPath,
  frigateEventStart,
  frigateVodPath,
  isFrigateVersion,
  liveCameras,
  parseFrigateEvents,
} from './index'

const feed = (messages: [string, string][]) =>
  messages.reduce((data, [t, p]) => reduceBusMessage(data, t, p, 0), emptyBusData).real

const ws01: [string, string][] = [
  ['renewvan/entity/camera/ws01/driver', '"camera"'],
  ['renewvan/entity/camera/ws01/reachable', 'true'],
  ['renewvan/entity/camera/ws01/stream_main', '"ws01_main"'],
  ['renewvan/entity/camera/ws01/stream_sub', '"ws01_sub"'],
]

describe('liveCameras', () => {
  it('lists complete cameras in id order, named by id when unnamed', () => {
    const state = feed([
      ...ws01,
      ['renewvan/entity/camera/gp5/driver', '"camera"'],
      ['renewvan/entity/camera/gp5/name', '"Rear"'],
      ['renewvan/entity/camera/gp5/reachable', 'false'],
      ['renewvan/entity/camera/gp5/stream_main', '"gp5_main"'],
      ['renewvan/entity/camera/gp5/stream_sub', '"gp5_sub"'],
      // Incomplete: never listed.
      ['renewvan/entity/camera/zz/reachable', 'true'],
    ])
    expect(liveCameras(state)).toEqual([
      {
        id: 'gp5',
        name: 'Rear',
        streamMain: 'gp5_main',
        streamSub: 'gp5_sub',
        reachable: false,
        ptz: null,
        lastDetectionAt: null,
      },
      {
        id: 'ws01',
        name: 'ws01',
        streamMain: 'ws01_main',
        streamSub: 'ws01_sub',
        reachable: true,
        ptz: null,
        lastDetectionAt: null,
      },
    ])
  })

  it("reads reachable as unknown while the camera's Driver is offline", () => {
    const state = feed([...ws01, ['renewvan/driver/camera/health', 'offline']])
    expect(liveCameras(state)[0].reachable).toBeNull()
  })

  it('drops values of the wrong type, stream names that are no go2rtc name, and other properties', () => {
    const state = feed([
      ...ws01,
      ['renewvan/entity/camera/ws01/reachable', '"yes"'],
      ['renewvan/entity/camera/ws01/stream_sub', '"../api/config"'],
      ['renewvan/entity/camera/ws01/person', 'true'],
    ])
    expect(state.cameras.ws01).toEqual({
      driver: 'camera',
      reachable: true,
      stream_main: 'ws01_main',
      stream_sub: 'ws01_sub',
    })
  })

  it('reads pan/tilt only once the position and both limits are known', () => {
    const angles: [string, string][] = [
      ['renewvan/entity/camera/ws01/pan_deg', '119'],
      ['renewvan/entity/camera/ws01/tilt_deg', '29'],
      ['renewvan/entity/camera/ws01/pan_max_deg', '355'],
    ]
    expect(liveCameras(feed([...ws01, ...angles]))[0].ptz).toBeNull()
    const state = feed([
      ...ws01,
      ...angles,
      ['renewvan/entity/camera/ws01/tilt_max_deg', '85'],
      ['renewvan/entity/camera/ws01/tilt_deg', '2.5'],
    ])
    expect(liveCameras(state)[0].ptz).toEqual({ pan: 119, tilt: 29, panMax: 355, tiltMax: 85 })
  })

  it('reads when its last Detection started, in ms', () => {
    const detection = {
      id: '1797858067.18-ab',
      label: 'person',
      started_at: '2026-12-21T13:01:07+00:00',
      ended_at: null,
      snapshot: '/s.jpg',
      clip: '/c.mp4',
    }
    const state = feed([
      ...ws01,
      ['renewvan/entity/camera/ws01/last_detection', JSON.stringify(detection)],
    ])
    expect(liveCameras(state)[0].lastDetectionAt).toBe(Date.parse('2026-12-21T13:01:07Z'))
  })

  it('forgets a cleared stream', () => {
    const state = feed([...ws01, ['renewvan/entity/camera/ws01/stream_sub', '']])
    expect(liveCameras(state)).toEqual([])
  })
})

describe('go2rtc paths', () => {
  it('point at the same-origin /go2rtc', () => {
    expect(cameraStillPath('ws01_sub')).toBe('/go2rtc/api/frame.jpeg?src=ws01_sub')
  })
})

describe('Frigate events', () => {
  it('lists person events newest first, paged by start time', () => {
    expect(frigateEventsPath(20)).toBe(
      '/frigate/api/events?labels=person&include_thumbnails=0&limit=20',
    )
    expect(frigateEventsPath(20, 1700000000.5)).toContain('&before=1700000000.5')
    expect(frigateClipPath('1.2-ab')).toBe('/frigate/api/events/1.2-ab/clip.mp4?padding=10')
    expect(frigateVodPath('ws01', 100.5, 130)).toBe(
      '/frigate/vod/ws01/start/90.5/end/130/master.m3u8',
    )
  })

  it('parses events, a recording one has no end, and drops strays', () => {
    const rows = parseFrigateEvents([
      { id: 'a', camera: 'ws01', start_time: 10, end_time: 20, has_clip: true, has_snapshot: true },
      {
        id: 'b',
        camera: 'ws01',
        start_time: 30,
        end_time: null,
        has_clip: false,
        has_snapshot: true,
      },
      { id: 'c' },
      null,
    ])
    expect(rows).toEqual([
      { id: 'a', camera: 'ws01', start: 10, end: 20, hasClip: true, hasSnapshot: true },
      { id: 'b', camera: 'ws01', start: 30, end: null, hasClip: false, hasSnapshot: true },
    ])
    expect(parseFrigateEvents({ error: 1 })).toEqual([])
  })

  it('reads when an event started from its id', () => {
    expect(frigateEventStart('1797858067.181055-onp5oq')).toBe(1797858067.181055)
    expect(frigateEventStart('nope')).toBeNull()
  })

  it('knows a Frigate version from the dashboard HTML a missing route falls back to', () => {
    expect(isFrigateVersion('0.18.4-e078001\n')).toBe(true)
    expect(isFrigateVersion('<!doctype html>')).toBe(false)
  })
})

describe('camera device page', () => {
  const fmt = (f: object) => `${JSON.stringify(f)}`
  it('reads the device-page properties and drops malformed ones', () => {
    const state = feed([
      ...ws01,
      ['renewvan/entity/camera/ws01/ip', '"192.0.2.5"'],
      ['renewvan/entity/camera/ws01/model', '"WS01"'],
      ['renewvan/entity/camera/ws01/detecting', 'true'],
      [
        'renewvan/entity/camera/ws01/stream_main_format',
        fmt({ video: 'H264', width: 1920, height: 1080, fps: 15, audio: 'PCMU' }),
      ],
      ['renewvan/entity/camera/ws01/stream_sub_format', fmt({ video: 'H264', audio: null })],
      ['renewvan/entity/camera/ws01/model', '""'],
    ])
    expect(state.cameras.ws01).toMatchObject({
      ip: '192.0.2.5',
      model: 'WS01',
      detecting: true,
      stream_main_format: { width: 1920 },
    })
    expect(state.cameras.ws01.stream_sub_format).toBeUndefined()
  })

  it('clears a stream format with an empty payload', () => {
    const f = fmt({ video: 'H264', width: 640, height: 360, audio: null })
    const state = feed([
      ...ws01,
      ['renewvan/entity/camera/ws01/stream_sub_format', f],
      ['renewvan/entity/camera/ws01/stream_sub_format', ''],
    ])
    expect(state.cameras.ws01.stream_sub_format).toBeUndefined()
  })

  it('words a stream format', () => {
    expect(
      streamFormatText({ video: 'H264', width: 1920, height: 1080, fps: 15, audio: 'PCMU' }),
    ).toBe('1080p · 15 fps · H.264 · G.711 audio')
    expect(streamFormatText({ video: 'H265', width: 640, height: 360, audio: null })).toBe(
      '360p · H.265 · no audio',
    )
    expect(streamFormatText(undefined)).toBe('—')
  })

  it('lists pan/tilt and detection rows only where the camera has them', () => {
    const base = { driver: 'camera', reachable: false, stream_main: 'a', stream_sub: 'b' }
    expect(cameraDetails(base).map((r) => r.value)).toEqual(['—', '—', '—', '—'])
    const rows = cameraDetails({
      ...base,
      pan_deg: 119,
      tilt_deg: 29,
      pan_max_deg: 355,
      tilt_max_deg: 85,
      detecting: false,
    })
    expect(rows.slice(4)).toEqual([
      { label: 'Pan/tilt', value: 'Pan 119° of 355° · Tilt 29° of 85°' },
      { label: 'Person detection', value: 'Off' },
      { label: 'Last Detection', value: 'None yet' },
    ])
  })

  it('marks an ongoing Detection', () => {
    const d = {
      id: 'e1',
      label: 'person',
      started_at: '2026-06-01T09:40:35+00:00',
      ended_at: null,
      snapshot: '/s',
      clip: '/c',
    }
    expect(detectionText(d)).toMatch(/ · ongoing$/)
    expect(detectionText({ ...d, ended_at: '2026-06-01T09:41:00+00:00' })).not.toMatch(/ongoing/)
  })
})

describe('cameraStatus', () => {
  it("reads the camera's reachable, unknown while its Driver is offline", () => {
    expect(cameraStatus({ reachable: true }, false)).toEqual({ text: 'Reachable', tone: 'ok' })
    expect(cameraStatus({ reachable: false }, false).text).toBe('Not reachable')
    expect(cameraStatus({ reachable: true }, true).text).toBe('Driver offline')
    expect(cameraStatus({}, false).tone).toBe('unknown')
  })
})
