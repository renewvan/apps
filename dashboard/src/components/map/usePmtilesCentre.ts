import { useEffect, useState } from 'react'
import {
  BASEMAP_PMTILES_PATH,
  PMTILES_HEADER_BYTES,
  pmtilesCentre,
  type LatLng,
} from '@renewvan/core/map'

/**
 * The centre the basemap file records in its header, read with one range request, or null until it
 * arrives or when the file cannot be read. Only asked for while `wanted`: a map with a van to show
 * never needs it.
 */
export function usePmtilesCentre(origin: string, wanted: boolean): LatLng | null {
  const [centre, setCentre] = useState<LatLng | null>(null)
  useEffect(() => {
    if (!wanted) return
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
