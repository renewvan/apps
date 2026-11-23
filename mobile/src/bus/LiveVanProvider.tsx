import { createContext, useContext, useState } from 'react'
import type { ReactNode } from 'react'
import { liveVan, type LiveVan } from '@renewvan/core/van'
import { useRenewvanBus } from './RenewvanBusProvider'

// The Live van (hub CONTEXT.md): the van as the screens show it, derived from the bus once per bus
// change by core's `liveVan`. Screens read this, never the bus's raw records (Settings' device and
// diagnostics views excepted).

const LiveVanContext = createContext<LiveVan | null>(null)

export function LiveVanProvider({ children }: { children: ReactNode }) {
  const bus = useRenewvanBus()
  // The last Live van and the bus it came from. A new bus value derives the next one from it, so
  // every part whose content did not change keeps its reference (and the whole van when none
  // did): a screen or widget that reads one part draws again only when that part changes.
  const [held, setHeld] = useState(() => ({ bus, van: liveVan(bus) }))
  let van = held.van
  if (held.bus !== bus) {
    van = liveVan(bus, held.van)
    setHeld({ bus, van })
  }
  return <LiveVanContext.Provider value={van}>{children}</LiveVanContext.Provider>
}

export function useLiveVan(): LiveVan {
  const van = useContext(LiveVanContext)
  if (van === null) throw new Error('useLiveVan needs a LiveVanProvider above it')
  return van
}

export type { LiveVan }
