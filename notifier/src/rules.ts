import { desiredAlerts, reconcile, type Alert, type DesiredAlerts } from '@renewvan/core/alerts'
import { liveVan } from '@renewvan/core/van'
import type { BusData, ConnectionStatus } from '@renewvan/core'

// What the notifier pushes, decided from the bus with no I/O, so it is tested without a broker or
// ntfy (`rules.test.ts`). The core alert rules run unchanged (one copy, shared with the dashboard and
// the phone); the notifier adds the two camera rules (hub#232) and leaves out the link alerts, which
// each phone raises about its own link.

/** A camera as the bus holds it (hub `schema/camera.schema.json`); every property may be absent. */
export interface CameraRecord {
  name?: string
  reachable?: boolean
  last_detection?: Detection
}

/** One person sighting (hub CONTEXT.md "Detection"). */
export interface Detection {
  id: string
  started_at: string
  ended_at: string | null
  snapshot: string
}

/** What the notifier remembers, persisted across restarts so it never sends an alert twice. */
export interface NotifierState {
  /** The alerts it has pushed and not yet cleared. */
  open: Alert[]
  /** The Detections it has pushed, newest last (`DETECTIONS_KEPT`). */
  detections: string[]
  /** Per camera: when its last person alert went out (the cooldown). */
  lastPersonAt: Record<string, number>
}

export const emptyState: NotifierState = { open: [], detections: [], lastPersonAt: {} }

export interface Inputs {
  bus: BusData
  cameras: Record<string, CameraRecord>
  /** Per camera: since when it has read `reachable: false` (ms), kept by the caller. */
  downSince: Record<string, number>
  /** The retained `renewvan/hub/armed`; absent reads as armed (the hub's default). */
  armed: boolean | undefined
  status: ConnectionStatus
  /** The retained state has had time to arrive since the last connect. */
  settled: boolean
  now: number
}

/** A pushed alert: one ntfy message, by its sequence id, or the clearing of one. */
export type Push =
  | { kind: 'open'; alert: Alert; priority: number; tags: string }
  /** `back`: a camera's quiet "back" message replaces its notification; any other is cleared. */
  | { kind: 'resolve'; alert: Alert; back?: string }
  | { kind: 'person'; camera: string; detection: Detection; title: string; priority: number }
  /** A Detection that is not pushed (disarmed, or in the camera's cooldown): only remembered. */
  | { kind: 'seen'; detection: Detection }

export const CAMERA_DOWN_MS = 2 * 60_000
export const PERSON_COOLDOWN_MS = 60_000
/** A Detection older than this is history (a retained replay), never pushed. */
export const DETECTION_FRESH_MS = 5 * 60_000
export const DETECTIONS_KEPT = 200

const cameraKey = (id: string) => `camera:${id}`
const isCameraKey = (key: string) => key.startsWith('camera:')
/** The alerts each phone raises itself about its own link (hub#232), never pushed. */
const isPushedKey = (key: string) =>
  key.startsWith('tank:') ||
  key.startsWith('driver:') ||
  key === 'starter-battery' ||
  isCameraKey(key)

/** The pushes the bus calls for now, given what was already pushed (`state`). */
export function pushesFor(state: NotifierState, inputs: Inputs): Push[] {
  const { bus, status, settled, now } = inputs
  // Never the Demo van: always the real one, whatever the shared Demo switch says.
  const van = liveVan({
    state: bus.real,
    status,
    settled,
    primaryBattery: bus.primaryBattery,
    starterBattery: bus.starterBattery,
    relayGroups: bus.relayGroups,
    relayGroupList: bus.relayGroupList,
    relayOrder: bus.relayOrder,
    vanDetails: bus.vanDetails,
    demoMode: false,
    winterMode: bus.winterMode,
  })
  const core = desiredAlerts(van, { status, lostSince: null, tailscale: null, settled, now })
  const camera = cameraAlerts(inputs)
  const desired: DesiredAlerts = {
    holding: {
      ...Object.fromEntries(Object.entries(core.holding).filter(([key]) => isPushedKey(key))),
      ...camera.holding,
    },
    unknown: (key) => (isCameraKey(key) ? camera.unknown(key) : core.unknown(key)),
  }
  const { opened, resolved } = reconcile(state.open, desired, now)
  return [
    ...opened.map((alert): Push => {
      const down = isCameraKey(alert.key)
      return {
        kind: 'open',
        alert,
        priority: down ? 2 : alert.type === 'error' ? 4 : 3,
        tags: down ? 'camera' : alert.type === 'error' ? 'rotating_light' : 'warning',
      }
    }),
    ...resolved.map((alert): Push => {
      if (!isCameraKey(alert.key)) return { kind: 'resolve', alert }
      const id = alert.key.slice('camera:'.length)
      return { kind: 'resolve', alert, back: `${inputs.cameras[id]?.name ?? id} back` }
    }),
    ...personPushes(state, inputs),
  ]
}

/** The camera-unreachable alerts: a camera that has read `reachable: false` for 2 minutes. */
function cameraAlerts({ bus, cameras, downSince, settled, now }: Inputs): DesiredAlerts {
  // Unknown, so neither raised nor cleared: before the retained state has arrived, and while the
  // Driver that says `reachable` is not online (its value is stale).
  if (!settled || bus.real.drivers.camera?.health !== 'online') {
    return { holding: {}, unknown: () => true }
  }
  const holding: DesiredAlerts['holding'] = {}
  const pending = new Set<string>()
  for (const [id, camera] of Object.entries(cameras)) {
    const since = downSince[id]
    if (camera.reachable !== false || since === undefined) continue
    if (now - since < CAMERA_DOWN_MS) {
      pending.add(cameraKey(id))
      continue
    }
    const name = camera.name ?? id
    holding[cameraKey(id)] = {
      type: 'warning',
      title: `${name} unreachable`,
      description: 'The camera has not answered for 2 minutes.',
    }
  }
  return {
    holding,
    // Down, but not yet for 2 minutes: an open one stays open (a restart must not read as "back").
    unknown: (key) => pending.has(key),
  }
}

function personPushes({ detections, lastPersonAt }: NotifierState, inputs: Inputs): Push[] {
  const { cameras, armed, settled, now } = inputs
  if (!settled) return []
  const pushes: Push[] = []
  for (const [id, camera] of Object.entries(cameras)) {
    const detection = camera.last_detection
    if (detection === undefined || detections.includes(detection.id)) continue
    // A replay of an old sighting (after a restart that lost the file) is history, never pushed.
    if (now - Date.parse(detection.started_at) > DETECTION_FRESH_MS) continue
    if (armed === false || now - (lastPersonAt[id] ?? -Infinity) < PERSON_COOLDOWN_MS) {
      pushes.push({ kind: 'seen', detection })
      continue
    }
    pushes.push({
      kind: 'person',
      camera: id,
      detection,
      title: `Person at ${camera.name ?? id}`,
      priority: 4,
    })
  }
  return pushes
}

/** `state` after `push` went out. */
export function afterPush(state: NotifierState, push: Push, now: number): NotifierState {
  switch (push.kind) {
    case 'open':
      return { ...state, open: [...state.open, push.alert] }
    case 'resolve':
      return { ...state, open: state.open.filter((a) => a.id !== push.alert.id) }
    case 'person':
      return {
        ...state,
        detections: remember(state.detections, push.detection.id),
        lastPersonAt: { ...state.lastPersonAt, [push.camera]: now },
      }
    case 'seen':
      return { ...state, detections: remember(state.detections, push.detection.id) }
  }
}

const remember = (ids: string[], id: string) => [...ids, id].slice(-DETECTIONS_KEPT)

/** An ntfy sequence id (its topic rule: `[-_A-Za-z0-9]{1,64}`) for an alert or Detection id. */
export const sequenceId = (id: string) => id.replace(/[^-_A-Za-z0-9]/g, '_').slice(-64)
