import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Map as MapView, useMap } from 'react-map-gl/maplibre'
import { useIsMobile } from '@/hooks/use-media-query'
import {
  VAN_ZOOM as ZOOM,
  basemapStyle,
  mapOpening,
  type LatLng,
  type MapOpening,
} from '@renewvan/core/map'
import {
  headingDeg,
  lastSeenText,
  mapVan,
  tiltReading,
  vanPosition,
  type VanPosition,
} from '@renewvan/core/sensors'
import type { Gps, Tilt } from '@/types'
import { useLiveVan } from '@/hooks/useLiveVan'
import { BasemapNotice } from './BasemapNotice'
import { GpsStatusNotice } from './GpsStatusNotice'
import { useVanPositionCache } from './useVanPositionCache'
import { usePmtilesCentre } from './usePmtilesCentre'
import { useNow } from '@/hooks/useNow'
import { useAttributionOpen } from './useAttributionOpen'
import { MapReadout } from './MapReadout'
import { VanMarker } from './VanMarker'
import { useLocationName } from './useLocationName'
import { useBasemapUnavailable } from './useBasemapUnavailable'
import { useMapLibreSetup } from './useMapLibreSetup'
import { RecenterButton } from './RecenterButton'
import { ZoomControls } from './ZoomControls'

/** The van's position and its pitch are the Live van's (`gps`, `tilt`). */
export interface MapPageProps {
  /** The app's theme: a dark app draws the dark map, a light one the light map. Dark is the default. */
  isDark?: boolean
  /**
   * `page` is the full-bleed Map page. `card` is the Start page's card: it fills the box its parent
   * gives it, with the zoom buttons tucked into the corner. The readout and attribution toggle are
   * the same as the page's.
   */
  variant?: 'page' | 'card'
  /** The van marker's body colour; the theme accent when empty. */
  vanColor?: string
}

/**
 * DEBUG: draw the van on the opening view's centre while there is no position, so the marker can be
 * seen without a GPS fix. Set to `false` (or delete it and the branch that reads it) to draw the van
 * only on a real fix.
 */
export const SHOW_VAN_WITHOUT_FIX = false

/** How often the van's age is re-read with no bus traffic: often enough for the 2-minute threshold. */
const AGE_TICK_MS = 15_000

/**
 * Full-bleed MapLibre map, always drawn, with the van as its subject: its live fix, else its last
 * known position (hub ADR 0038; this browser's cache while the hub is unreachable), drawn greyed with
 * how long ago it was seen. With no position at all it opens on the map file's own centre (or the
 * built-in one) with a status notice instead. A live van faces the way it is travelling (GPS course,
 * only while moving) and pitches with the tilt device. The map is a live view, not a navigator: it
 * re-centres only when the page remounts, or once when the van first appears on a map that opened
 * without it.
 */
export function MapPage({ isDark = true, variant = 'page', vanColor }: MapPageProps) {
  // The first complete GPS record (a single GPS device per hub), and the tilt unless its Driver is
  // offline, when the van stays level.
  const { gps, tilt } = useLiveVan()
  const now = useNow(AGE_TICK_MS)
  const bus = vanPosition(gps, now)
  const cached = useVanPositionCache(bus)
  return (
    <MapScene
      record={gps?.record}
      van={mapVan(bus, cached)}
      vanHasGps={gps !== undefined || cached !== null}
      now={now}
      tilt={tilt.record}
      isDark={isDark}
      variant={variant}
      vanColor={vanColor}
    />
  )
}

/**
 * Moves the map once: to the van when it first appears on a map that opened without it, and before
 * that to the map file's centre once it is known, for a map that opened on the built-in one.
 * Renders nothing; lives inside `<Map>`.
 */
function Recentre({
  van,
  fileCentre,
  openedOn,
}: {
  van: LatLng | null
  fileCentre: LatLng | null
  openedOn: MapOpening['on']
}) {
  const { current: map } = useMap()
  const onVan = useRef(openedOn === 'van')
  const onFile = useRef(false)
  const latitude = van?.latitude
  const longitude = van?.longitude
  useEffect(() => {
    if (!map || onVan.current) return
    if (latitude !== undefined && longitude !== undefined) {
      onVan.current = true
      map.jumpTo({ center: [longitude, latitude], zoom: ZOOM })
    } else if (fileCentre && openedOn === 'default' && !onFile.current) {
      onFile.current = true
      map.jumpTo({ center: [fileCentre.longitude, fileCentre.latitude], zoom: ZOOM })
    }
  }, [map, latitude, longitude, fileCentre, openedOn])
  return null
}

function MapScene({
  record,
  van,
  vanHasGps,
  now,
  tilt,
  isDark,
  variant,
  vanColor,
}: {
  record: Gps | undefined
  van: VanPosition | null
  vanHasGps: boolean
  now: number
  tilt: Partial<Tilt> | undefined
  isDark: boolean
  variant: 'page' | 'card'
  vanColor?: string
}) {
  const isCard = variant === 'card'
  const live = van !== null && !van.stale
  // Course, speed and pitch describe the van now: a last known position has none of them.
  const heading = live && record ? headingDeg(record.course_deg, record.speed_kmh) : null
  const { pitch } = tiltReading(live ? tilt : undefined)
  const latitude = van?.latitude
  const longitude = van?.longitude
  const placeName = useLocationName(latitude, longitude)
  // Decided once, when the page mounts: `initialViewState` centres only once.
  const [opening] = useState(() => mapOpening({ van, vanHasGps, phone: null, fileCentre: null }))
  const origin = window.location.origin
  const fileCentre = usePmtilesCentre(origin, opening.on === 'default' && van === null)
  const initialView = { latitude: opening.latitude, longitude: opening.longitude, zoom: ZOOM }
  // The basemap is the dashboard's own origin (offline), so the style needs the page's origin. It
  // is memoised: built per render, MapLibre would reload the style on every GPS message. It
  // changes only with the theme, which is the one time the map should repaint in other colours.
  const style = useMemo(() => basemapStyle(origin, isDark ? 'dark' : 'light'), [origin, isDark])
  useMapLibreSetup()
  const { unavailable, onError, onSourceData } = useBasemapUnavailable()
  const isMobile = useIsMobile()
  const section = useRef<HTMLElement>(null)
  // Whether MapLibre's (i) is open: its credit then takes room beside the readout.
  const creditsOpen = useAttributionOpen(section)

  return (
    // `isolate`: MapLibre's controls and attribution carry their own z-index, which otherwise
    // competes with unrelated page UI (the toast region) in the root stacking context. Isolation
    // caps them to this subtree so the map can never paint over anything outside it.
    <section
      ref={section}
      data-testid={isCard ? 'map-card' : 'pane-map'}
      className={
        isCard
          ? 'relative isolate size-full overflow-hidden rounded-[inherit]'
          : 'relative isolate min-h-0 flex-1 overflow-hidden'
      }
    >
      {/* `initialViewState` centres once: the map is a live view, so the van moves on a still map
          and the view only re-centres when the page remounts (or `RecentreOnFirstFix`). */}
      <MapView
        initialViewState={initialView}
        mapStyle={style}
        onError={onError}
        onSourceData={onSourceData}
        scrollZoom={false}
        // MapLibre's own (i) on every size: `compact` keeps the round button at any width. It would
        // start open (the credit's text beside the button), so `useAttributionOpen` closes it.
        attributionControl={{ compact: true }}
        style={{ width: '100%', height: '100%' }}
      >
        {longitude !== undefined && latitude !== undefined ? (
          <VanMarker
            longitude={longitude}
            latitude={latitude}
            heading={heading}
            pitch={pitch}
            color={vanColor}
            stale={!live}
          />
        ) : (
          SHOW_VAN_WITHOUT_FIX && (
            <VanMarker
              longitude={initialView.longitude}
              latitude={initialView.latitude}
              heading={heading}
              pitch={pitch}
              color={vanColor}
            />
          )
        )}
        <Recentre van={van} fileCentre={fileCentre} openedOn={opening.on} />
        <RecenterButton
          position={van && [van.latitude, van.longitude]}
          zoom={ZOOM}
          className={isCard ? 'top-3 left-3' : undefined}
        />
        <ZoomControls className={isCard ? 'top-3 right-3' : undefined} />
      </MapView>
      {unavailable && <BasemapNotice />}
      {/* Bottom-left, where it always was. MapLibre's (i) is bottom-right; on a phone, opening it
          would run its credit under a whole readout, so the readout shrinks to its GPS badge then. */}
      {van ? (
        <MapReadout
          record={live ? record : undefined}
          heading={heading}
          placeName={placeName ?? undefined}
          lastSeen={live ? undefined : lastSeenText(van.fixedAt, now)}
          compact={isMobile && creditsOpen}
          className="absolute bottom-2.5 left-2.5"
        />
      ) : (
        <GpsStatusNotice
          satellites={record?.satellites_in_use}
          compact={isMobile && creditsOpen}
          className="absolute bottom-2.5 left-2.5"
        />
      )}
    </section>
  )
}
