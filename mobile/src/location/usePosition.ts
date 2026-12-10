import { createContext, useContext } from 'react'
import type { Position, PositionPermission } from './position'

export interface PositionState {
  /** This phone's own position, never the van's: the map draws it as a dot beside the van. */
  phone: Position | null
  status: PositionPermission | null
  /** The only action that can show the system permission prompt. */
  requestPermission: () => Promise<void>
}

export const PositionContext = createContext<PositionState | null>(null)

/** This phone's position and location permission, shared app-wide by `PositionProvider`. */
export function usePosition(): PositionState {
  const value = useContext(PositionContext)
  if (!value) throw new Error('usePosition must be used inside PositionProvider')
  return value
}
