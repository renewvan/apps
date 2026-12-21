import { readFileSync } from 'node:fs'
import { rename, writeFile } from 'node:fs/promises'
import mqtt from 'mqtt'
import { emptyBusData, reduceBusMessage, TOPIC_ALL, type ConnectionStatus } from '@renewvan/core'
import {
  afterPush,
  emptyState,
  pushesFor,
  sequenceId,
  type CameraRecord,
  type NotifierState,
  type Push,
} from './rules'

// The notifier (hub ADR 0041): reads the bus, runs the alert rules (`rules.ts`) and pushes each
// alert to the hub's ntfy, which the phones subscribe to. Everything here is wiring: the broker,
// ntfy, Frigate's snapshots and the state file.

const env = (name: string, fallback?: string): string => {
  const value = process.env[name] || fallback
  if (value === undefined) throw new Error(`${name} is not set`)
  return value
}

const MQTT_URL = `mqtt://${env('MQTT_HOST', 'mosquitto')}:${env('MQTT_PORT', '1883')}`
const NTFY_URL = env('NTFY_URL', 'http://ntfy')
const NTFY_TOPIC = env('NTFY_TOPIC', 'alerts')
const NTFY_TOKEN = env('NTFY_TOKEN')
const FRIGATE_URL = env('FRIGATE_URL', 'http://frigate:5000')
/** The hub's address as a phone reaches it (the tailnet one), for links; none when unset. */
const HUB_URL = process.env.HUB_URL?.replace(/\/$/, '')
const STATE_PATH = env('STATE_PATH', '/data/state.json')
const SETTLE_MS = Number(env('SETTLE_MS', '5000'))
const TICK_MS = 10_000

const CAMERA_TOPIC = /^renewvan\/entity\/camera\/([^/]+)\/([^/]+)$/
const TOPIC_ARMED = 'renewvan/hub/armed'

let state = loadState()
let bus = emptyBusData
const cameras: Record<string, CameraRecord> = {}
const downSince: Record<string, number> = {}
let armed: boolean | undefined
let status: ConnectionStatus = 'connecting'
let settled = false
let settleTimer: NodeJS.Timeout | undefined

function loadState(): NotifierState {
  try {
    return { ...emptyState, ...(JSON.parse(readFileSync(STATE_PATH, 'utf8')) as NotifierState) }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('state unreadable', error)
    return emptyState
  }
}

async function saveState(): Promise<void> {
  // Replaced atomically: a half-written file after a power cut would re-send every open alert.
  await writeFile(`${STATE_PATH}.tmp`, JSON.stringify(state))
  await rename(`${STATE_PATH}.tmp`, STATE_PATH)
}

function parse(payload: string): unknown {
  try {
    return JSON.parse(payload)
  } catch {
    return undefined
  }
}

function onMessage(topic: string, payload: string, now: number): void {
  bus = reduceBusMessage(bus, topic, payload, now)
  if (topic === TOPIC_ARMED) {
    const value = parse(payload)
    armed = typeof value === 'boolean' ? value : undefined
    return
  }
  const match = CAMERA_TOPIC.exec(topic)
  if (match === null) return
  const [, id, property] = match
  const record: Record<string, unknown> = { ...cameras[id] }
  const value = parse(payload)
  if (value === undefined) delete record[property]
  else record[property] = value
  cameras[id] = record as CameraRecord
  if (record.reachable !== false) delete downSince[id]
  else downSince[id] ??= now
}

interface NtfyRequest {
  method: 'POST' | 'PUT'
  body?: string | ArrayBuffer
  headers?: Record<string, string>
}

async function ntfy(path: string, init: NtfyRequest): Promise<void> {
  const response = await fetch(`${NTFY_URL}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${NTFY_TOKEN}`, ...init.headers },
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new Error(`ntfy ${path}: ${response.status} ${await response.text()}`)
}

const publish = (message: Record<string, unknown>) =>
  ntfy('/', { method: 'POST', body: JSON.stringify({ topic: NTFY_TOPIC, ...message }) })

/** A header value ntfy decodes (RFC 2047), so a camera's name may be any text. */
const header = (text: string) =>
  /^[\x20-\x7e]*$/.test(text) ? text : `=?UTF-8?B?${Buffer.from(text).toString('base64')}?=`

async function snapshot(path: string): Promise<ArrayBuffer | undefined> {
  // Frigate's own port inside the compose network (no login); the path is the hub's /frigate one.
  try {
    const response = await fetch(`${FRIGATE_URL}${path.replace(/^\/frigate/, '')}`, {
      signal: AbortSignal.timeout(10_000),
    })
    if (response.ok) return await response.arrayBuffer()
    console.error(`snapshot ${path}: ${response.status}`)
  } catch (error) {
    console.error(`snapshot ${path}:`, error)
  }
  return undefined
}

async function send(push: Push): Promise<void> {
  switch (push.kind) {
    case 'open': {
      const { alert, priority, tags } = push
      return publish({
        sequence_id: sequenceId(alert.id),
        title: alert.title,
        message: alert.description,
        priority,
        tags: [tags],
      })
    }
    case 'resolve': {
      const id = sequenceId(push.alert.id)
      if (push.back === undefined) return ntfy(`/${NTFY_TOPIC}/${id}/clear`, { method: 'PUT' })
      return publish({
        sequence_id: id,
        title: push.back,
        message: 'It answers again.',
        priority: 1,
      })
    }
    case 'person': {
      const { detection, title, priority } = push
      const click =
        HUB_URL && `${HUB_URL}/frigate/explore?event_id=${encodeURIComponent(detection.id)}`
      const message = 'Tap to see the snapshot and clip.'
      const id = sequenceId(`person-${detection.id}`)
      const image = await snapshot(detection.snapshot)
      if (image === undefined) {
        return publish({
          sequence_id: id,
          title,
          message,
          priority,
          tags: ['bust_in_silhouette'],
          click,
        })
      }
      return ntfy(`/${NTFY_TOPIC}`, {
        method: 'PUT',
        body: image,
        headers: {
          'X-Sequence-ID': id,
          Title: header(title),
          Message: message,
          Priority: String(priority),
          Tags: 'bust_in_silhouette',
          Filename: 'snapshot.jpg',
          ...(click ? { Click: click } : {}),
        },
      })
    }
    case 'seen':
      return
  }
}

// One evaluation at a time (a push still going out must not be sent again by the next one), and
// at most one waiting: a burst of bus messages is one evaluation.
let running: Promise<void> = Promise.resolve()
let queued = false
function evaluate(): void {
  if (queued) return
  queued = true
  running = running
    .then(() => {
      queued = false
      return evaluateOnce()
    })
    .catch((error: unknown) => console.error('evaluation failed:', error))
}

async function evaluateOnce(): Promise<void> {
  const now = Date.now()
  const pushes = pushesFor(state, { bus, cameras, downSince, armed, status, settled, now })
  if (pushes.length === 0) return
  for (const push of pushes) {
    try {
      await send(push)
      console.log(`${push.kind} ${'alert' in push ? push.alert.id : push.detection.id}`)
      state = afterPush(state, push, now)
    } catch (error) {
      // Not recorded: the next evaluation tries it again.
      console.error(`${push.kind} failed:`, error)
    }
  }
  await saveState().catch((error: unknown) => console.error('state not saved', error))
}

const client = mqtt.connect(MQTT_URL, {
  username: process.env.MQTT_USERNAME || undefined,
  password: process.env.MQTT_PASSWORD || undefined,
  clientId: `renewvan-notifier-${process.pid}`,
  reconnectPeriod: 5_000,
})
client.on('connect', () => {
  console.log(`connected to ${MQTT_URL}`)
  status = 'connected'
  settled = false
  clearTimeout(settleTimer)
  // The retained burst arrives right after the subscribe; until it has, nothing is raised or cleared.
  settleTimer = setTimeout(() => {
    settled = true
    evaluate()
  }, SETTLE_MS)
  client.subscribe(TOPIC_ALL)
})
client.on('message', (topic, payload) => {
  onMessage(topic, payload.toString(), Date.now())
  if (settled) evaluate()
})
client.on('close', () => {
  status = 'disconnected'
  settled = false
})
client.on('error', (error) => console.error('mqtt:', error.message))
setInterval(evaluate, TICK_MS)

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    client.end(true, {}, () => process.exit(0))
  })
}
