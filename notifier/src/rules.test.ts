import { describe, expect, it } from 'vite-plus/test'
import { emptyBusData } from '@renewvan/core'
import {
  emptyRenewvanBusState,
  type BusData,
  type RenewvanBusState,
  type Tank,
} from '@renewvan/core'
import {
  afterPush,
  CAMERA_DOWN_MS,
  emptyState,
  PERSON_COOLDOWN_MS,
  pushesFor,
  sequenceId,
  type CameraRecord,
  type Inputs,
  type NotifierState,
  type Push,
} from './rules'

const NOW = Date.parse('2026-12-16T12:00:00Z')
const alarmTank: Tank = {
  fluid_type: 'fresh_water',
  capacity_l: 100,
  level_pct: 5,
  status: 'ok',
  volume_since_full_l: 95,
  volume_since_empty_l: 5,
  alarm_state: 'alarm',
}
const online = (key: string) => ({
  [key]: {
    info: { driver: key, product: key, source: 'test', version: 'v1', publishes: [key] },
    health: 'online' as const,
  },
})
const bus = (
  real: Partial<RenewvanBusState> = {},
  demo: Partial<RenewvanBusState> = {},
): BusData => ({
  ...emptyBusData,
  real: { ...emptyRenewvanBusState, drivers: { ...online('tank'), ...online('camera') }, ...real },
  demo: { ...emptyRenewvanBusState, ...demo },
})
const detection = (id: string, startedAgoMs = 0) => ({
  id,
  label: 'person',
  started_at: new Date(NOW - startedAgoMs).toISOString().replace(/\.\d+Z$/, '+00:00'),
  ended_at: null,
  snapshot: `/frigate/api/events/${id}/snapshot.jpg`,
  clip: `/frigate/api/events/${id}/clip.mp4`,
})
const inputs = (over: Partial<Inputs> = {}): Inputs => ({
  bus: bus(),
  cameras: {},
  downSince: {},
  armed: undefined,
  status: 'connected',
  settled: true,
  now: NOW,
  ...over,
})
/** Applies every push, as main.ts does once each one went out. */
const run = (state: NotifierState, over: Partial<Inputs> = {}) => {
  const pushes = pushesFor(state, inputs(over))
  return { pushes, state: pushes.reduce((s, p) => afterPush(s, p, over.now ?? NOW), state) }
}
const kinds = (pushes: Push[]) => pushes.map((p) => p.kind)

describe('core alerts', () => {
  it('pushes a tank alarm once, then clears it when it resolves', () => {
    const first = run(emptyState, { bus: bus({ tanks: { fresh: alarmTank } }) })
    expect(first.pushes).toMatchObject([
      { kind: 'open', alert: { key: 'tank:fresh', title: 'Fresh water tank alarm' }, priority: 4 },
    ])
    expect(run(first.state, { bus: bus({ tanks: { fresh: alarmTank } }) }).pushes).toEqual([])
    const cleared = run(first.state, {
      bus: bus({ tanks: { fresh: { ...alarmTank, alarm_state: 'ok' } } }),
    })
    expect(cleared.pushes).toMatchObject([{ kind: 'resolve', alert: { key: 'tank:fresh' } }])
    expect(cleared.pushes[0]).not.toHaveProperty('back')
    expect(cleared.state.open).toEqual([])
  })

  it('clears nothing before the retained state has settled', () => {
    const open = run(emptyState, { bus: bus({ tanks: { fresh: alarmTank } }) }).state
    expect(run(open, { bus: bus(), settled: false, status: 'disconnected' }).pushes).toEqual([])
  })

  it('never pushes the demo van or the link alerts', () => {
    const demo = bus({}, { tanks: { fresh: alarmTank }, drivers: online('tank') })
    expect(run(emptyState, { bus: { ...demo, demoMode: true } }).pushes).toEqual([])
    expect(run(emptyState, { status: 'disconnected' }).pushes).toEqual([])
  })

  it('pushes a Driver offline once its grace has run out, at warning priority', () => {
    const offline = bus({
      drivers: {
        ...online('camera'),
        tank: { ...online('tank').tank, health: 'offline', offlineSince: NOW },
      },
    })
    expect(run(emptyState, { bus: offline }).pushes).toEqual([])
    expect(run(emptyState, { bus: offline, now: NOW + 60_000 }).pushes).toMatchObject([
      { kind: 'open', alert: { key: 'driver:tank', title: 'Tank driver offline' }, priority: 3 },
    ])
  })
})

describe('camera unreachable', () => {
  const down: Record<string, CameraRecord> = { ws01: { name: 'Rear camera', reachable: false } }

  it('waits 2 minutes, pushes once at low priority, then a quiet "back"', () => {
    const early = run(emptyState, { cameras: down, downSince: { ws01: NOW - CAMERA_DOWN_MS + 1 } })
    expect(early.pushes).toEqual([])
    const opened = run(emptyState, { cameras: down, downSince: { ws01: NOW - CAMERA_DOWN_MS } })
    expect(opened.pushes).toMatchObject([
      {
        kind: 'open',
        alert: { key: 'camera:ws01', title: 'Rear camera unreachable' },
        priority: 2,
      },
    ])
    const back = run(opened.state, { cameras: { ws01: { name: 'Rear camera', reachable: true } } })
    expect(back.pushes).toMatchObject([{ kind: 'resolve', back: 'Rear camera back' }])
  })

  it('keeps an open one open across a restart, while it is down again but not yet 2 minutes', () => {
    const opened = run(emptyState, { cameras: down, downSince: { ws01: NOW - CAMERA_DOWN_MS } })
    expect(run(opened.state, { cameras: down, downSince: { ws01: NOW } }).pushes).toEqual([])
  })

  it('decides nothing while driver-camera is offline (its reachable is stale)', () => {
    // Just gone offline: inside its own grace, so no Driver alert either.
    const offline = bus({ drivers: { camera: { health: 'offline', offlineSince: NOW } } })
    const opened = run(emptyState, { cameras: down, downSince: { ws01: NOW - CAMERA_DOWN_MS } })
    expect(run(emptyState, { bus: offline, cameras: down, downSince: { ws01: 0 } }).pushes).toEqual(
      [],
    )
    expect(run(opened.state, { bus: offline, cameras: {} }).pushes).toEqual([])
  })
})

describe('person Detection', () => {
  const seen = (id: string, over: Partial<Inputs> = {}) =>
    run(emptyState, {
      cameras: { ws01: { name: 'Rear camera', last_detection: detection(id) } },
      ...over,
    })

  it('pushes a new Detection once, with the camera name', () => {
    const first = seen('a')
    expect(first.pushes).toMatchObject([
      { kind: 'person', camera: 'ws01', title: 'Person at Rear camera' },
    ])
    const again = run(first.state, { cameras: { ws01: { last_detection: detection('a') } } })
    expect(again.pushes).toEqual([])
  })

  it('only remembers it while disarmed, and pushes nothing when armed again', () => {
    const disarmed = seen('a', { armed: false })
    expect(kinds(disarmed.pushes)).toEqual(['seen'])
    const rearmed = run(disarmed.state, {
      cameras: { ws01: { last_detection: detection('a') } },
      armed: true,
    })
    expect(rearmed.pushes).toEqual([])
  })

  it('holds a 60 s cooldown per camera', () => {
    const first = seen('a')
    const cams = (id: string) => ({ ws01: { last_detection: detection(id) } })
    expect(
      kinds(run(first.state, { cameras: cams('b'), now: NOW + PERSON_COOLDOWN_MS - 1 }).pushes),
    ).toEqual(['seen'])
    expect(
      kinds(run(first.state, { cameras: cams('c'), now: NOW + PERSON_COOLDOWN_MS }).pushes),
    ).toEqual(['person'])
  })

  it('never pushes an old Detection replayed after a restart', () => {
    const old = { ws01: { last_detection: detection('a', 10 * 60_000) } }
    expect(run(emptyState, { cameras: old }).pushes).toEqual([])
  })
})

it('turns any id into an ntfy sequence id', () => {
  expect(sequenceId('tank:fresh-1765886400000')).toBe('tank_fresh-1765886400000')
  expect(sequenceId('person-1718000000.123-abc')).toBe('person-1718000000_123-abc')
})
