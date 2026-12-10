import { describe, expect, it } from 'vite-plus/test'
import { DEFAULT_CENTRE } from './mapStyle'
import { PMTILES_HEADER_BYTES, mapOpening, pmtilesCentre } from './opening'
import { parseMapThemeChoice, resolveMapTheme } from './theme'

/** A v3 header with the given centre, as `pmtiles extract` writes it. */
function header(latitude: number, longitude: number, magic = 'PMTiles', version = 3): Uint8Array {
  const bytes = new Uint8Array(PMTILES_HEADER_BYTES)
  bytes.set(Array.from({ length: magic.length }, (_, i) => magic.charCodeAt(i)))
  bytes[7] = version
  const view = new DataView(bytes.buffer)
  view.setInt32(119, Math.round(longitude * 1e7), true)
  view.setInt32(123, Math.round(latitude * 1e7), true)
  return bytes
}

describe('pmtilesCentre', () => {
  it('reads the centre a v3 header records', () => {
    expect(pmtilesCentre(header(48, 7.825))).toEqual({ latitude: 48, longitude: 7.825 })
  })

  it('reads nothing from a short, foreign or older file', () => {
    expect(pmtilesCentre(new Uint8Array(10))).toBeNull()
    expect(pmtilesCentre(header(48, 7.8, '<!DOCTY'))).toBeNull()
    expect(pmtilesCentre(header(48, 7.8, 'PMTiles', 2))).toBeNull()
  })
})

describe('mapOpening', () => {
  const van = { latitude: 1, longitude: 2 }
  const phone = { latitude: 3, longitude: 4 }
  const fileCentre = { latitude: 5, longitude: 6 }

  it('opens on the van whenever it has a position, live or last known', () => {
    expect(mapOpening({ van, vanHasGps: true, phone, fileCentre })).toEqual({ ...van, on: 'van' })
  })

  it('opens on the phone only for a van that has never had a GPS', () => {
    expect(mapOpening({ van: null, vanHasGps: false, phone, fileCentre })).toEqual({
      ...phone,
      on: 'phone',
    })
    expect(mapOpening({ van: null, vanHasGps: true, phone, fileCentre })).toEqual({
      ...fileCentre,
      on: 'default',
    })
  })

  it("falls back to the file's centre, then the built-in one", () => {
    expect(mapOpening({ van: null, vanHasGps: false, phone: null, fileCentre: null })).toEqual({
      ...DEFAULT_CENTRE,
      on: 'default',
    })
  })
})

describe('map theme choice', () => {
  it('resolves auto against the app, and keeps a pinned look', () => {
    expect(resolveMapTheme('auto', true)).toBe('dark')
    expect(resolveMapTheme('auto', false)).toBe('light')
    expect(resolveMapTheme('dark', false)).toBe('dark')
  })

  it('reads an unknown stored value as auto', () => {
    expect(parseMapThemeChoice('sepia')).toBe('auto')
    expect(parseMapThemeChoice('light')).toBe('light')
  })
})
