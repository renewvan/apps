import { useEffect, useState } from 'react'

/** Where the hub serves Frigate's UI (person detections, their snapshots and clips), behind its login (renewvan/hub#234). */
export const FRIGATE_UI_PATH = '/frigate/'

/** Frigate's `/api/version` answers a bare version such as `0.18.4-e078001`. */
const FRIGATE_VERSION = /^\d+\.\d+/

/**
 * Whether this page's host serves Frigate's UI: asked once, from Frigate's version endpoint. False
 * until it answers, when the hub runs without Frigate (Caddy answers 502), and on the Kiosk, whose
 * `http://localhost` has no /frigate route: its nginx falls back to the dashboard's own HTML,
 * which is no version.
 */
export function useFrigateUi(): boolean {
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    let cancelled = false
    const probe = async () => {
      try {
        const res = await fetch(`${FRIGATE_UI_PATH}api/version`)
        const ok = res.ok && FRIGATE_VERSION.test((await res.text()).trim())
        if (!cancelled) setAvailable(ok)
      } catch {
        // No network or no hub: the row stays hidden.
      }
    }
    void probe()
    return () => {
      cancelled = true
    }
  }, [])
  return available
}
