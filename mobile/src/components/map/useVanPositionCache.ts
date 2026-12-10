import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'
import {
  parseCachedVanPosition,
  type CachedVanPosition,
  type VanPosition,
} from '@renewvan/core/sensors'

const STORAGE_KEY = 'renewvan.vanPosition'

/**
 * This phone's copy of the van's last position, at full precision with its fix time, for when the
 * hub cannot be reached: the bus is the source of truth (hub ADR 0038). Returns what was stored
 * (null until it is read), and keeps the store current from `position` (the bus's). Its own key, not
 * the preferences: it changes with every fix.
 */
export function useVanPositionCache(position: VanPosition | null): CachedVanPosition | null {
  const [cached, setCached] = useState<CachedVanPosition | null>(null)
  useEffect(() => {
    let live = true
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (live) setCached(parseCachedVanPosition(JSON.parse(raw ?? 'null')))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])
  const latitude = position?.latitude
  const longitude = position?.longitude
  const fixedAt = position?.fixedAt
  useEffect(() => {
    if (latitude === undefined || longitude === undefined || fixedAt === undefined) return
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ latitude, longitude, fixedAt })).catch(
      () => {},
    )
  }, [latitude, longitude, fixedAt])
  return cached
}
