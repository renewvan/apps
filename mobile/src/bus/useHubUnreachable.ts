import { HUB_LINK_GRACE_MS } from '@renewvan/core/alerts'
import { useEffect, useState } from 'react'
import { useRenewvanBus } from './RenewvanBusProvider'

/** The hub has been out of reach for `HUB_LINK_GRACE_MS`: a Wi-Fi handover or a reconnect is not. */
export function useHubUnreachable(): boolean {
  const { status } = useRenewvanBus()
  const connected = status === 'connected'
  const [unreachable, setUnreachable] = useState(false)
  // Keyed on `connected` alone: the client cycles disconnected → connecting every reconnect, and
  // restarting the wait on each flip would never let it run out.
  useEffect(() => {
    if (connected) return
    const timer = setTimeout(() => setUnreachable(true), HUB_LINK_GRACE_MS)
    return () => {
      clearTimeout(timer)
      setUnreachable(false)
    }
  }, [connected])
  return unreachable
}
