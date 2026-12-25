import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from 'react'
import type { ReactNode } from 'react'
import { ALERT_KEYS, desiredAlerts } from '@renewvan/core/alerts'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import { useNow } from '@/hooks/useNow'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { useSession } from '@/session/SessionProvider'
import {
  applyAlerts,
  detectionUnseen,
  logReducer,
  parseAlertLog,
  storedLog,
  type AlertEntry,
} from './alertLog'
import { usePushedAlerts } from './alertStream'
import { dismissAlert, notifyAlert, useOpenAlertsOnTap } from './notifications'

// The alert log, kept on the phone and kept current from the Live van: the dashboard's alert history
// (`useAlertToasts` + `useAlertHistory`) as one provider. What an alert is and when it opens or
// resolves is core's alert rules (`@renewvan/core/alerts`); this is the state, the storage and the
// notifications around it. In Demo mode the demo van's alerts are listed and notified like any
// other, but never stored (`storedLog`). Where the hub pushes its alerts (`usePushedAlerts`), the
// phone posts only what the hub never pushes: its own link alerts and the demo van's.

const STORAGE_KEY = 'renewvan.alertHistory.v1'
/** When this phone last looked at its Alerts (ms): a Detection after it is "unseen". */
const DETECTIONS_SEEN_KEY = 'renewvan.detectionsSeenAt.v1'

/** An alert the hub never pushes (hub ADR 0041): about this phone's own link, or the demo van. */
const postedByPhone = ({ key }: AlertEntry) =>
  key === ALERT_KEYS.tailscale || key.startsWith('demo:')

interface AlertsValue {
  /** What the list shows, newest first: the log without the alerts the user deleted while open. */
  entries: AlertEntry[]
  /** Alerts whose condition still holds and that have not been deleted. */
  openCount: number
  /** Deletes one alert. An open one stays quiet until its condition clears, then may come back. */
  remove: (id: string) => void
  /** Deletes every resolved alert. */
  clearResolved: () => void
  /** Whether the hub's alerts reach this phone as pushes (`usePushedAlerts`). */
  pushed: boolean
  /** A camera saw a person since the Alerts were last looked at: the bell's dot. */
  unseenDetection: boolean
  /** The Alerts are being looked at: every Detection so far is seen. */
  markDetectionsSeen: () => void
}

const AlertsContext = createContext<AlertsValue | null>(null)

export function AlertsProvider({ children }: { children: ReactNode }) {
  const { status, settled, tailscale } = useRenewvanBus()
  const van = useLiveVan()
  const { connection } = useSession()
  const { alertsEnabled } = usePreferences()
  const [entries, dispatch] = useReducer(logReducer, [])
  const [loaded, setLoaded] = useState(false)
  const [seenAt, setSeenAt] = useState<number | null>(null)
  const pushed = usePushedAlerts()
  // Re-renders with no bus traffic, so a Driver's offline alert opens once its grace has run out.
  useNow(10_000)
  useOpenAlertsOnTap()

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => dispatch({ type: 'set', entries: parseAlertLog(raw) }))
      // A log that cannot be read starts empty for this run.
      .catch(() => {})
      .finally(() => setLoaded(true))
    // A first run starts from now: a Detection from before the app was installed is no news.
    void AsyncStorage.getItem(DETECTIONS_SEEN_KEY)
      .then((raw) => Number(raw) || Date.now())
      .catch(() => Date.now())
      .then(setSeenAt)
  }, [])

  const markDetectionsSeen = useCallback(() => setSeenAt(Date.now()), [])
  // Stored from the first run on, so a Detection while the app was closed still reads unseen.
  useEffect(() => {
    if (seenAt !== null) AsyncStorage.setItem(DETECTIONS_SEEN_KEY, String(seenAt)).catch(() => {})
  }, [seenAt])
  const unseenDetection = detectionUnseen(van.cameras, seenAt)

  useEffect(() => {
    if (loaded)
      AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(storedLog(entries))).catch(() => {})
  }, [entries, loaded])

  // Every render: it is a cheap diff that changes nothing (and returns the same array) unless an
  // alert opened or resolved. Signed out there is no van to raise alerts about.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- every render, on purpose
  useEffect(() => {
    if (!loaded || connection === null) return
    // `lostSince: null`: the phone never alerts on its own link (a Wi-Fi handover, a tunnel); the
    // tab pages grey out instead (`useHubUnreachable`). An old open one resolves.
    const desired = desiredAlerts(van, {
      status,
      lostSince: null,
      tailscale,
      settled,
      now: Date.now(),
    })
    const next = applyAlerts(entries, desired, Date.now())
    if (next.entries === entries) return
    dispatch({ type: 'set', entries: next.entries })
    for (const entry of next.resolved) dismissAlert(entry).catch(() => {})
    if (!alertsEnabled) return
    for (const entry of next.opened) {
      if (!pushed || postedByPhone(entry)) notifyAlert(entry).catch(() => {})
    }
  })

  // Another van's alerts are not this one's: signing out forgets the log along with the van.
  useEffect(() => {
    if (loaded && connection === null) dispatch({ type: 'set', entries: [] })
  }, [loaded, connection])

  const value = useMemo<AlertsValue>(() => {
    const visible = entries.filter((e) => !e.dismissed)
    return {
      entries: visible,
      openCount: visible.filter((e) => e.resolvedAt === undefined).length,
      remove: (id) => {
        const entry = entries.find((e) => e.id === id)
        if (entry) dismissAlert(entry).catch(() => {})
        dispatch({ type: 'remove', id })
      },
      clearResolved: () => dispatch({ type: 'clearResolved' }),
      pushed,
      unseenDetection,
      markDetectionsSeen,
    }
  }, [entries, pushed, unseenDetection, markDetectionsSeen])
  return <AlertsContext.Provider value={value}>{children}</AlertsContext.Provider>
}

export function useAlerts(): AlertsValue {
  const value = useContext(AlertsContext)
  if (value === null) throw new Error('useAlerts needs an AlertsProvider above it')
  return value
}
