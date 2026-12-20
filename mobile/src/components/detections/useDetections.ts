import { useEffect, useState } from 'react'
import {
  FRIGATE_VERSION_PATH,
  frigateEventPath,
  frigateEventsPath,
  isFrigateVersion,
  parseFrigateEvent,
  parseFrigateEvents,
  type FrigateEvent,
} from '@renewvan/core/camera'
import { useHubMedia } from '@/components/cameras/useHubMedia'
import { useSession } from '@/session/SessionProvider'

/** Rows per request: a screenful and a bit, more as the list is scrolled. */
const PAGE = 20

/** Frigate's JSON through the hub, with the session in the platform's cookie store. */
async function getJson(origin: string, path: string): Promise<unknown> {
  const res = await fetch(`${origin}${path}`, { credentials: 'include' })
  if (!res.ok) throw new Error(`Frigate answered ${res.status}`)
  return res.json()
}

/**
 * Whether the hub serves Frigate to this session, asked once (hub#234): false until it answers, and
 * for good when Frigate is off (Caddy answers 502) or the answer is not a version.
 */
export function useFrigateAvailable(): boolean {
  const { connection } = useSession()
  const origin = connection?.target.kind === 'hub' ? connection.target.origin : null
  // The origin that answered, so a different hub reads as unanswered until it does.
  const [answered, setAnswered] = useState<string | null>(null)
  useEffect(() => {
    if (origin === null) return
    let cancelled = false
    void fetch(`${origin}${FRIGATE_VERSION_PATH}`, { credentials: 'include' })
      .then(async (res) => res.ok && isFrigateVersion(await res.text()))
      .catch(() => false)
      .then((ok) => {
        if (!cancelled && ok) setAnswered(origin)
      })
    return () => {
      cancelled = true
    }
  }, [origin])
  return origin !== null && answered === origin
}

export interface Detections {
  events: FrigateEvent[]
  loading: boolean
  error: boolean
  /** False once a page came back short: the 14-day retention is read to its end. */
  more: boolean
  loadMore: () => void
  /** Drops a Detection from the list, once it is deleted in Frigate. */
  remove: (id: string) => void
}

/** Person Detections newest first, a page at a time, paged by the oldest start time so far. */
export function useDetections(): Detections {
  const hub = useHubMedia()
  const origin = hub?.origin ?? null
  const [events, setEvents] = useState<FrigateEvent[]>([])
  const [error, setError] = useState(false)
  const [more, setMore] = useState(true)
  // Page `n` is asked for, and `done` is the last one answered: loading is the gap between them.
  const [ask, setAsk] = useState<{ n: number; before?: number }>({ n: 1 })
  const [done, setDone] = useState(0)

  useEffect(() => {
    if (origin === null) return
    let cancelled = false
    getJson(origin, frigateEventsPath(PAGE, ask.before))
      .then((raw) => {
        if (cancelled) return
        const page = parseFrigateEvents(raw)
        setError(false)
        setMore(page.length === PAGE)
        // Ids already shown (a boundary event that shares a start time) are not listed twice.
        setEvents((all) => [...all, ...page.filter((e) => !all.some((a) => a.id === e.id))])
        setDone(ask.n)
      })
      .catch(() => {
        if (cancelled) return
        setError(true)
        setDone(ask.n)
      })
    return () => {
      cancelled = true
    }
  }, [origin, ask])

  const loading = origin !== null && done < ask.n
  const loadMore = () => {
    if (!loading && more) setAsk({ n: ask.n + 1, before: events.at(-1)?.start })
  }
  const remove = (id: string) => setEvents((all) => all.filter((e) => e.id !== id))
  return { events, loading, error, more, loadMore, remove }
}

export type DetectionState =
  | { kind: 'loading' }
  | { kind: 'gone' }
  | { kind: 'error' }
  | { kind: 'found'; event: FrigateEvent }

/** One Detection by id (an alert tap names it): "gone" is Frigate's 404, past its retention. */
export function useDetection(id: string): DetectionState {
  const hub = useHubMedia()
  const origin = hub?.origin ?? null
  const [answer, setAnswer] = useState<{ id: string; state: DetectionState } | null>(null)
  useEffect(() => {
    if (origin === null) return
    let cancelled = false
    void fetch(`${origin}${frigateEventPath(id)}`, { credentials: 'include' })
      .then(async (res): Promise<DetectionState> => {
        if (res.status === 404) return { kind: 'gone' }
        if (!res.ok) return { kind: 'error' }
        const event = parseFrigateEvent(await res.json())
        return event ? { kind: 'found', event } : { kind: 'gone' }
      })
      .catch((): DetectionState => ({ kind: 'error' }))
      .then((state) => {
        if (!cancelled) setAnswer({ id, state })
      })
    return () => {
      cancelled = true
    }
  }, [origin, id])
  return answer?.id === id ? answer.state : { kind: 'loading' }
}
