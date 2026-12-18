import { describe, expect, it } from 'vite-plus/test'
import { emptyBusData, reduceBusMessage } from '../index'
import {
  cameraNames,
  cameraStillPath,
  frigateClipPath,
  frigateEventsPath,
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
      },
      {
        id: 'ws01',
        name: 'ws01',
        streamMain: 'ws01_main',
        streamSub: 'ws01_sub',
        reachable: true,
        ptz: null,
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

  it('forgets a cleared stream', () => {
    const state = feed([...ws01, ['renewvan/entity/camera/ws01/stream_sub', '']])
    expect(liveCameras(state)).toEqual([])
  })
})

describe('cameraNames', () => {
  it('names each camera, or gives its id', () => {
    expect(cameraNames({ ws01: { name: 'Front' }, gp5: {} }, ['ws01', 'gp5'])).toBe('Front, gp5')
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
    expect(frigateClipPath('1.2-ab')).toBe('/frigate/api/events/1.2-ab/clip.mp4')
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

  it('knows a Frigate version from the dashboard HTML a missing route falls back to', () => {
    expect(isFrigateVersion('0.18.4-e078001\n')).toBe(true)
    expect(isFrigateVersion('<!doctype html>')).toBe(false)
  })
})
