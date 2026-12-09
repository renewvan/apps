import { useEffect } from 'react'
import { EMPTY_VAN_DETAILS, localVanDetailsToShare } from '@renewvan/core/vanDetails'
import { useCommands } from '@/bus/commands'
import { useRenewvanBus } from '@/bus/RenewvanBusProvider'
import { usePreferences } from './PreferencesProvider'

/**
 * Carries the van's details this phone kept on its own over to the hub, once (hub ADR 0036): as
 * soon as the hub's details have arrived, each filled-in detail is sent if the hub has none
 * (`localVanDetailsToShare`), and this phone's copy is emptied either way, so the hub stays the
 * only copy. Nothing happens while the hub's details are unknown.
 */
export function useShareLocalVanDetails(): void {
  const { van, update } = usePreferences()
  const { vanDetails } = useRenewvanBus()
  const { setVanDetail } = useCommands()
  const kept = Object.values(van).some((value) => value !== '')
  useEffect(() => {
    if (vanDetails === null || !kept) return
    for (const [field, value] of localVanDetailsToShare(van, vanDetails)) setVanDetail(field, value)
    update({ van: EMPTY_VAN_DETAILS })
  }, [vanDetails, kept, van, setVanDetail, update])
}

/** Mounts `useShareLocalVanDetails` where the bus and the preferences are both provided. */
export function ShareLocalVanDetails() {
  useShareLocalVanDetails()
  return null
}
