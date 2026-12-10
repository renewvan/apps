import { useEffect, useState } from 'react'
import {
  parseCachedVanPosition,
  type CachedVanPosition,
  type VanPosition,
} from '@renewvan/core/sensors'

const STORAGE_KEY = 'renewvan-dashboard-van-position'

function readCache(): CachedVanPosition | null {
  try {
    return parseCachedVanPosition(JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? 'null'))
  } catch {
    return null
  }
}

/**
 * This browser's copy of the van's last position, at full precision with its fix time, for when the
 * hub cannot be reached: the bus is the source of truth (hub ADR 0038). Returns what was stored when
 * the page mounted, and keeps the store current from `position` (the bus's). A fix arrives every few
 * seconds; one ~70-byte write each is nothing next to a wrong "last seen" after the hub goes quiet.
 */
export function useVanPositionCache(position: VanPosition | null): CachedVanPosition | null {
  const [cached] = useState(readCache)
  const latitude = position?.latitude
  const longitude = position?.longitude
  const fixedAt = position?.fixedAt
  useEffect(() => {
    if (latitude === undefined || longitude === undefined || fixedAt === undefined) return
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ latitude, longitude, fixedAt }))
    } catch {
      // Storage full or blocked: the map falls back to the bus alone.
    }
  }, [latitude, longitude, fixedAt])
  return cached
}
