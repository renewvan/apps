import { DEFAULT_CENTRE } from './mapStyle'

export interface LatLng {
  latitude: number
  longitude: number
}

/** Bytes of a PMTiles v3 header: an app fetches `Range: bytes=0-126` and hands them here. */
export const PMTILES_HEADER_BYTES = 127

/**
 * The centre a PMTiles v3 archive records in its header (`pmtiles extract` writes the box's centre),
 * or null for anything that is not a readable v3 header. The map file then names its own region,
 * and a rebuilt file for another region needs no code change.
 */
export function pmtilesCentre(header: ArrayBuffer | Uint8Array): LatLng | null {
  const bytes = header instanceof Uint8Array ? header : new Uint8Array(header)
  if (bytes.length < PMTILES_HEADER_BYTES) return null
  const magic = String.fromCharCode(...bytes.subarray(0, 7))
  if (magic !== 'PMTiles' || bytes[7] !== 3) return null
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const longitude = view.getInt32(119, true) / 1e7
  const latitude = view.getInt32(123, true) / 1e7
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null
  return { latitude, longitude }
}

/** Where the map opens, and on what: the van, this phone, or the map file's own centre. */
export interface MapOpening extends LatLng {
  on: 'van' | 'phone' | 'default'
}

/**
 * Where the map opens. The van is the subject (live or last known); a van that has never had a GPS
 * at all opens on this phone's position, since there is nothing else to track; otherwise the map
 * file's centre, else `DEFAULT_CENTRE`.
 */
export function mapOpening({
  van,
  vanHasGps,
  phone,
  fileCentre,
}: {
  van: LatLng | null
  /** Whether the van has ever had a GPS: a record on the bus or a cached position. */
  vanHasGps: boolean
  phone: LatLng | null
  fileCentre: LatLng | null
}): MapOpening {
  if (van !== null) return { latitude: van.latitude, longitude: van.longitude, on: 'van' }
  if (!vanHasGps && phone !== null) {
    return { latitude: phone.latitude, longitude: phone.longitude, on: 'phone' }
  }
  return { ...(fileCentre ?? DEFAULT_CENTRE), on: 'default' }
}
