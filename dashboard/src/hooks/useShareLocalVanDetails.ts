import { useEffect } from 'react'
import {
  EMPTY_VAN_DETAILS,
  localVanDetailsToShare,
  readVanDetails,
  type VanDetails,
} from '@renewvan/core/vanDetails'
import type { Commands } from '@renewvan/core'

/** Where this browser kept the van's details before the hub shared them. */
export const LOCAL_VAN_DETAILS_KEY = 'renewvan-dashboard-van'

function readLocal(raw: string): VanDetails {
  try {
    return readVanDetails(JSON.parse(raw))
  } catch {
    return EMPTY_VAN_DETAILS
  }
}

/**
 * Carries the van's details this browser kept on its own over to the hub, once (hub ADR 0036): as
 * soon as the hub's details have arrived (`shared` not null), each filled-in detail is sent if the
 * hub has none (`localVanDetailsToShare`), and this browser's copy is forgotten either way, so the
 * hub stays the only copy. Nothing happens while the hub's details are unknown.
 */
export function useShareLocalVanDetails(
  shared: VanDetails | null,
  setVanDetail: Commands['setVanDetail'],
): void {
  useEffect(() => {
    if (shared === null) return
    const raw = window.localStorage.getItem(LOCAL_VAN_DETAILS_KEY)
    if (raw === null) return
    for (const [field, value] of localVanDetailsToShare(readLocal(raw), shared)) {
      setVanDetail(field, value)
    }
    window.localStorage.removeItem(LOCAL_VAN_DETAILS_KEY)
  }, [shared, setVanDetail])
}
