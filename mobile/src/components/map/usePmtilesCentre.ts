import { useEffect, useState } from 'react'
import {
  BASEMAP_PMTILES_PATH,
  PMTILES_HEADER_BYTES,
  pmtilesCentre,
  type LatLng,
} from '@renewvan/core/map'

/**
 * The centre the hub's basemap file records in its header, read with one range request (the
 * session rides on the platform's cookie store, as for every request to the hub), or null until it
 * arrives, when the file cannot be read, or with no hub (`origin` null). Only asked for while
 * `wanted`: a map with a van to show never needs it.
 */
export function usePmtilesCentre(origin: string | null, wanted: boolean): LatLng | null {
  const [centre, setCentre] = useState<LatLng | null>(null)
  useEffect(() => {
    if (!wanted || origin === null) return
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch(`${origin}${BASEMAP_PMTILES_PATH}`, {
          headers: { Range: `bytes=0-${PMTILES_HEADER_BYTES - 1}` },
        })
        if (!res.ok) return
        const next = pmtilesCentre(await res.arrayBuffer())
        if (!cancelled) setCentre(next)
      } catch {
        // No file or no network: the built-in centre stays.
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [origin, wanted])
  return centre
}
