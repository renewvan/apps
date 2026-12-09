import { useMemo } from 'react'
import { useStoredState } from '@/hooks/useStoredState'
import { withoutStarter, type PowerSnapshot } from '@renewvan/core/power'

const STORAGE_KEY = 'renewvan-dashboard-show-starter'

/** On by default: the starter battery is worth a glance, and the choice is one switch away. */
function parseShowStarter(stored: string | null): boolean {
  return stored === null ? true : stored === 'true'
}

/**
 * Whether the power layouts draw the starter battery (Van orbs: its own orb by the alternator; the
 * tiles: a line in the Alternator's). Settings › General › Display & Appearance › Power page.
 * Browser-local preference with no bus topic, persisted like `usePowerLayout`.
 */
export function useShowStarter(): [boolean, (show: boolean) => void] {
  return useStoredState<boolean>(STORAGE_KEY, parseShowStarter)
}

/** The Live van's power snapshot as the layouts should draw it: without the starter when it is hidden. */
export function useShownFlow(flow: PowerSnapshot): PowerSnapshot {
  const [show] = useShowStarter()
  return useMemo(() => (show ? flow : withoutStarter(flow)), [show, flow])
}
