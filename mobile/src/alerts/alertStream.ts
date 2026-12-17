import * as Linking from 'expo-linking'
import { useEffect } from 'react'
import { AlertStream } from '../../modules/alert-stream'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { useSession } from '@/session/SessionProvider'

// The alerts the hub pushes (hub ADR 0041), on Android: a native foreground service holds the hub's
// ntfy stream and posts them, also while the app is closed (`modules/alert-stream`). This keeps the
// service in step with the session and the phone's "Show alert notifications" choice.

/** ntfy's own port on the hub (hub ADR 0041), on the same host the owner signed in to. */
const NTFY_PORT = '2586'

/** Where a hub's ntfy is: plain HTTP on its own port, on the van LAN or the tailnet. */
export function ntfyUrlOf(origin: string): string {
  return `http://${new URL(origin).hostname}:${NTFY_PORT}`
}

/**
 * Starts or stops the service, and whether the hub's alerts reach this phone as pushes: then the
 * app posts only what the hub cannot know (its own link alerts). False on iOS, on a direct broker
 * connection and on a hub that hands over no ntfy token.
 */
export function usePushedAlerts(): boolean {
  const { status, connection } = useSession()
  const { alertsEnabled } = usePreferences()
  const origin = connection?.target.kind === 'hub' ? connection.target.origin : null
  const token = connection?.config.ntfyToken
  const pushed = AlertStream !== null && origin !== null && token !== undefined

  useEffect(() => {
    // Until the stored van is read, there is nothing to decide: stopping would lose the catch-up.
    if (AlertStream === null || status === 'loading') return
    if (alertsEnabled && origin !== null && token !== undefined)
      AlertStream.start(ntfyUrlOf(origin), token, Linking.createURL('/alerts'))
    else AlertStream.stop()
  }, [status, alertsEnabled, origin, token])

  return pushed
}
