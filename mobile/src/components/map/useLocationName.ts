import { useEffect, useState } from 'react'
import { parsePlaceName, placeCell, reverseGeocodeUrl } from '@renewvan/core/map'

// Nominatim's usage policy asks each app to identify itself; a browser sends its Referer, the
// phone sends this.
const HEADERS = { 'User-Agent': 'Renewvan mobile (github.com/renewvan/apps)' }

/**
 * The name of the place at a position (Nominatim reverse geocoding), as the dashboard's Map page
 * looks it up: once per ~110 m cell, the last name kept on screen while the next one loads or when
 * a lookup fails, and a response for a cell the van has already left dropped. Null until a name
 * arrives, while there is no position, or when the place has none.
 */
export function useLocationName(lat: number | undefined, lon: number | undefined): string | null {
  const cell = lat === undefined || lon === undefined ? null : placeCell(lat, lon)
  const cellLat = cell?.lat
  const cellLon = cell?.lon
  const [name, setName] = useState<string | null>(null)

  useEffect(() => {
    if (cellLat === undefined || cellLon === undefined) return
    let cancelled = false
    const load = async () => {
      try {
        const res = await fetch(reverseGeocodeUrl(cellLat, cellLon), {
          headers: HEADERS,
          // No cookies: this is not the hub, and the session must never leave it.
          credentials: 'omit',
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const next = parsePlaceName(await res.json())
        if (!cancelled) setName(next)
      } catch {
        // Offline or refused: the last name (or the coordinates) stays on screen.
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [cellLat, cellLon])

  return name
}
