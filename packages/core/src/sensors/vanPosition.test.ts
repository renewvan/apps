import { describe, expect, it } from 'vite-plus/test'
import type { Gps } from '../types'
import {
  POSITION_STALE_MS,
  lastSeenText,
  mapVan,
  parseCachedVanPosition,
  vanPosition,
} from './vanPosition'

const NOW = Date.parse('2026-11-24T12:00:00+00:00')
const FIX: Gps = {
  fix_quality: 'gps',
  satellites_in_use: 8,
  latitude: 47.9958,
  longitude: 7.8528,
  fix_time: '2026-11-24T11:59:57+00:00',
}
const gps = (record: Partial<Gps>, driverOffline = false) => ({
  record: { ...FIX, ...record } as Gps,
  driverOffline,
})

describe('vanPosition', () => {
  it('is live for a recent fix from an online Driver', () => {
    expect(vanPosition(gps({}), NOW)).toEqual({
      latitude: 47.9958,
      longitude: 7.8528,
      fixedAt: NOW - 3000,
      stale: false,
    })
  })

  it('keeps the last known position after the fix is lost, as stale (hub ADR 0038)', () => {
    expect(vanPosition(gps({ fix_quality: 'no_fix' }), NOW)).toMatchObject({
      latitude: 47.9958,
      stale: true,
    })
  })

  it('is stale once the fix is older than the threshold, or its Driver is offline', () => {
    const old = new Date(NOW - POSITION_STALE_MS - 1000).toISOString()
    expect(vanPosition(gps({ fix_time: old }), NOW)?.stale).toBe(true)
    expect(vanPosition(gps({}, true), NOW)?.stale).toBe(true)
  })

  it('treats an undated fix as stale with an unknown age', () => {
    expect(vanPosition(gps({ fix_time: undefined }), NOW)).toMatchObject({
      fixedAt: null,
      stale: true,
    })
  })

  it('has no position without coordinates, or without a GPS', () => {
    expect(vanPosition(gps({ latitude: undefined }), NOW)).toBeNull()
    expect(vanPosition(undefined, NOW)).toBeNull()
  })
})

describe('mapVan', () => {
  const cached = { latitude: 1, longitude: 2, fixedAt: NOW - 3_600_000 }

  it('prefers the bus, and draws the cache as stale only without one', () => {
    const bus = vanPosition(gps({}), NOW)
    expect(mapVan(bus, cached)).toBe(bus)
    expect(mapVan(null, cached)).toEqual({ ...cached, stale: true })
    expect(mapVan(null, null)).toBeNull()
  })
})

describe('parseCachedVanPosition', () => {
  it('reads back a stored position, dated or not', () => {
    expect(parseCachedVanPosition({ latitude: 1, longitude: 2, fixedAt: 3 })).toEqual({
      latitude: 1,
      longitude: 2,
      fixedAt: 3,
    })
    expect(parseCachedVanPosition({ latitude: 1, longitude: 2, fixedAt: null })?.fixedAt).toBeNull()
  })

  it.each([null, 'x', [1, 2], { latitude: 91, longitude: 0, fixedAt: null }, { latitude: 1 }])(
    'rejects %j',
    (stored) => expect(parseCachedVanPosition(stored)).toBeNull(),
  )
})

describe('lastSeenText', () => {
  it.each([
    [null, 'Last seen: time unknown'],
    [NOW - 20_000, 'Last seen just now'],
    [NOW - 5 * 60_000, 'Last seen 5 min ago'],
    [NOW - 3 * 3_600_000, 'Last seen 3 h ago'],
    [NOW - 24 * 3_600_000, 'Last seen 1 day ago'],
    [NOW - 50 * 3_600_000, 'Last seen 2 days ago'],
  ])('%s reads %s', (fixedAt, text) => expect(lastSeenText(fixedAt, NOW)).toBe(text))
})
