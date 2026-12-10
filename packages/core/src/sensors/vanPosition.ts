import type { Gps } from '../types'

/** A fix older than this is no longer live: the van is drawn as last seen. */
export const POSITION_STALE_MS = 2 * 60_000

/**
 * Where the van is, or was last seen. `fixedAt` is the fix's own time (`fix_time`, the GPS's UTC
 * clock, in ms), never when the message arrived: a retained fix is delivered at connect time however
 * old it is (hub ADR 0038). Null when the publisher does not date its fixes.
 */
export interface VanPosition {
  latitude: number
  longitude: number
  fixedAt: number | null
  /** Not a live fix: lost, too old, undated, from an offline Driver or from this device's cache. */
  stale: boolean
}

/** What a device keeps of the van's last position, for when the hub cannot be reached. */
export type CachedVanPosition = Omit<VanPosition, 'stale'>

const isCoordinate = (value: unknown, limit: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= limit

function parseFixTime(value: string | undefined): number | null {
  if (value === undefined) return null
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? null : ms
}

/**
 * The van's position from the Live van's GPS: the live fix, else the last known one. A lost fix keeps
 * its coordinates and `fix_time` retained (hub ADR 0038), so a `no_fix` record still places the van,
 * as stale. Null while the bus holds no coordinates at all.
 */
export function vanPosition(
  gps: { record: Gps; driverOffline: boolean } | undefined,
  now: number,
): VanPosition | null {
  if (gps === undefined) return null
  const { latitude, longitude, fix_quality, fix_time } = gps.record
  if (!isCoordinate(latitude, 90) || !isCoordinate(longitude, 180)) return null
  const fixedAt = parseFixTime(fix_time)
  const stale =
    fix_quality === 'no_fix' ||
    gps.driverOffline ||
    fixedAt === null ||
    now - fixedAt > POSITION_STALE_MS
  return { latitude, longitude, fixedAt, stale }
}

/** A cached position read back from storage, or null for anything that is not one. */
export function parseCachedVanPosition(stored: unknown): CachedVanPosition | null {
  if (typeof stored !== 'object' || stored === null) return null
  const { latitude, longitude, fixedAt } = stored as Record<string, unknown>
  if (!isCoordinate(latitude, 90) || !isCoordinate(longitude, 180)) return null
  if (fixedAt !== null && !(typeof fixedAt === 'number' && Number.isFinite(fixedAt))) return null
  return { latitude, longitude, fixedAt }
}

/**
 * The van the map shows: the bus's position (the hub is the source of truth), else this device's
 * cache of it, which is never live.
 */
export function mapVan(
  bus: VanPosition | null,
  cached: CachedVanPosition | null,
): VanPosition | null {
  if (bus !== null) return bus
  return cached === null ? null : { ...cached, stale: true }
}

/** `Last seen just now`, `5 min ago`, `3 h ago`, `2 days ago`; `time unknown` for an undated fix. */
export function lastSeenText(fixedAt: number | null, now: number): string {
  if (fixedAt === null) return 'Last seen: time unknown'
  const minutes = Math.floor(Math.max(0, now - fixedAt) / 60_000)
  if (minutes < 1) return 'Last seen just now'
  if (minutes < 60) return `Last seen ${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Last seen ${hours} h ago`
  const days = Math.floor(hours / 24)
  return `Last seen ${days} ${days === 1 ? 'day' : 'days'} ago`
}
