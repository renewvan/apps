import { useMemo } from 'react'
import { useSession } from '@/session/SessionProvider'

/**
 * The hub's origin and the session to send it, for the native image and video players, which do
 * not share the app's cookie store. Only ever sent to that origin; null without a hub sign-in.
 */
export function useHubMedia(): { origin: string; headers: Record<string, string> } | null {
  const { connection } = useSession()
  const origin = connection?.target.kind === 'hub' ? connection.target.origin : null
  const cookie = connection?.cookie
  return useMemo(() => {
    if (origin === null) return null
    const headers: Record<string, string> = cookie ? { Cookie: cookie } : {}
    return { origin, headers }
  }, [origin, cookie])
}
