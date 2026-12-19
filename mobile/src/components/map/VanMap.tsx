import {
  Camera,
  GeoJSONSource,
  Layer,
  Map as MapView,
  Marker,
  type CameraRef,
  type CircleLayerStyle,
  type MapRef,
} from '@maplibre/maplibre-react-native'
import {
  Clock,
  Info,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minus,
  Navigation,
  Plus,
  Satellite,
  type LucideIcon,
} from 'lucide-react-native'
import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
  type RefObject,
} from 'react'
import { Button, Dialog } from 'heroui-native'
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Svg, { Circle, Path } from 'react-native-svg'
import { useLiveVan } from '@/bus/LiveVanProvider'
import {
  VAN_BODY_PATH,
  VAN_BUMPER_PATH,
  VAN_HEADLIGHT_COLOR,
  VAN_GLASS_PATHS,
  VAN_HEADLIGHT_PATH,
  VAN_HUBS,
  VAN_SIDE_H,
  VAN_SIDE_PATH,
  VAN_SIDE_W,
  VAN_TAILLIGHT_COLOR,
  VAN_TAILLIGHT_PATH,
  VAN_TYRE_PATHS,
} from '@renewvan/brand'
import { tabular } from '@/components/ui'
import { accuracyRadius } from './accuracyRing'
import { useLocationName } from './useLocationName'
import { usePmtilesCentre } from './usePmtilesCentre'
import { useVanPositionCache } from './useVanPositionCache'
import { useNow } from '@/hooks/useNow'
import {
  MAP_CREDITS,
  VAN_ZOOM as ZOOM,
  basemapStyle,
  creditLinkLabel,
  emptyBasemapStyle,
  mapOpening,
  resolveMapTheme,
  type LatLng,
  type MapThemeChoice,
} from '@renewvan/core/map'
import {
  sideViewRotation,
  tiltReading,
  compassPoint,
  facesLeft,
  headingDeg,
  lastSeenText,
  mapVan,
  vanPosition,
} from '@renewvan/core/sensors'
import { useOverlayTop } from '@/components/settings/kit'
import { usePreferences } from '@/preferences/PreferencesProvider'
import { useSession } from '@/session/SessionProvider'
import { radius, useTheme } from '@/theme'
import type { Gps } from '@/types'
import { usePosition, type PositionState } from '@/location/usePosition'

// The van on a map, as the dashboard's Map page draws it (dashboard `components/map/MapPage.tsx`):
// a native MapLibre map of the same Protomaps style, read from the same offline `basemap.pmtiles`
// the hub serves, with the van drawn at the hub's GPS fix and a fix / satellites / speed / heading
// readout over its corner. Nothing falls back to an online map: outside the file's area, or
// without the file, the map is the style's empty ground with the van on it.

/** Dark glass, a faint white border and white text: the look of everything laid over the map. */
function Glass({
  children,
  style,
  status,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  /** Announced when it appears: a notice, not a control. */
  status?: boolean
}) {
  return (
    <View
      accessibilityRole={status ? 'alert' : undefined}
      pointerEvents={status ? 'none' : 'auto'}
      style={[styles.glass, style]}
    >
      {children}
    </View>
  )
}

/** A 44pt glass button over the map. */
function MapButton({
  icon: Icon,
  label,
  disabled,
  onPress,
}: {
  icon: LucideIcon
  label: string
  disabled?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
      onPress={onPress}
      style={[styles.glass, styles.button, { opacity: disabled ? 0.5 : 1 }]}
    >
      <Icon size={20} color="#ffffff" />
    </Pressable>
  )
}

const VAN_W = 58
const VAN_H = (VAN_W * VAN_SIDE_H) / VAN_SIDE_W
const OUTLINE = '#0f172a'
const GLASS_GREY = '#9e9e9e'
const STALE_GREY = '#6b7280'

/**
 * The van on the map: the filled side view, in the owner's colour or else the accent. It mirrors to face the way it is
 * heading and pitches with the tilt sensor, pivoting on its wheels as the tilt widget does.
 */
const VanArt = memo(function VanArt({
  heading,
  pitch,
  color,
  stale,
}: {
  heading: number | null
  pitch: number | null
  /** `#rrggbb`; the theme accent when empty. */
  color: string
  /** A last known position: grey and faded instead of the van's colour. */
  stale: boolean
}) {
  const { colors } = useTheme()
  const fill = stale ? STALE_GREY : color || colors.accent
  return (
    <View
      // The mirror also flips the child's rotation, so a left-facing van's nose-up pitch is still
      // the plain value: it turns the other way on screen.
      style={{
        width: VAN_W,
        height: VAN_H,
        opacity: stale ? 0.6 : 1,
        transform: [{ scaleX: facesLeft(heading) ? -1 : 1 }],
      }}
    >
      <View
        style={{
          transformOrigin: 'bottom',
          transform: [{ rotate: `${sideViewRotation(pitch)}deg` }],
        }}
      >
        <Svg width={VAN_W} height={VAN_H} viewBox={`0 0 ${VAN_SIDE_W} ${VAN_SIDE_H}`}>
          <Path d={VAN_BODY_PATH} fill={fill} />
          <Path d={VAN_BUMPER_PATH} fill={fill} />
          {VAN_GLASS_PATHS.map((d) => (
            <Path key={d} d={d} fill={GLASS_GREY} />
          ))}
          {VAN_TYRE_PATHS.map((d) => (
            <Path key={d} d={d} fill={OUTLINE} />
          ))}
          <Path d={VAN_HEADLIGHT_PATH} fill={VAN_HEADLIGHT_COLOR} />
          <Path d={VAN_TAILLIGHT_PATH} fill={VAN_TAILLIGHT_COLOR} />
          {VAN_HUBS.map(([cx, cy]) => (
            <Circle key={cx} cx={cx} cy={cy} r={4.2} fill={GLASS_GREY} />
          ))}
          <Path
            d={VAN_SIDE_PATH}
            fill="none"
            stroke={OUTLINE}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </View>
    </View>
  )
})

/** `47.9955° N, 7.8529° E`: where the van is, to about ten metres. */
export function formatCoordinates(latitude: number, longitude: number): string {
  const part = (value: number, positive: string, negative: string) =>
    `${Math.abs(value).toFixed(4)}° ${value < 0 ? negative : positive}`
  return `${part(latitude, 'N', 'S')}, ${part(longitude, 'E', 'W')}`
}

/**
 * The place / fix / satellites / speed / heading readout over the map's bottom-left corner. The
 * place is its name, looked up online as the dashboard's is, else the coordinates. For a last known
 * position it is the place and how long ago the van was seen, with no live figures.
 */
function Readout({
  latitude,
  longitude,
  record,
  heading,
  lastSeen,
}: {
  latitude: number
  longitude: number
  /** The live fix; undefined for a last known position. */
  record: Gps | undefined
  heading: number | null
  /** `Last seen 3 h ago`, for a last known position. */
  lastSeen: string | undefined
}) {
  const { colors } = useTheme()
  const placeName = useLocationName(latitude, longitude)
  return (
    <Glass style={styles.readout}>
      <View style={styles.row}>
        <MapPin size={16} color="#ffffff" />
        <Text selectable numberOfLines={2} style={[styles.place, !placeName && tabular]}>
          {placeName ?? formatCoordinates(latitude, longitude)}
        </Text>
      </View>
      {lastSeen !== undefined && (
        <View style={styles.row}>
          <Clock size={16} color="#ffffff" />
          <Text style={styles.figure}>{lastSeen}</Text>
        </View>
      )}
      {record && (
        <View style={styles.figures}>
          <View style={[styles.fix, { backgroundColor: colors.success }]}>
            <Text style={[styles.fixText, { color: colors.successForeground }]}>
              {record.fix_quality.toUpperCase()}
            </Text>
          </View>
          <View
            style={styles.row}
            accessible
            accessibilityLabel={`${record.satellites_in_use} satellites in use`}
          >
            <Satellite size={16} color="#ffffff" />
            <Text style={styles.figure}>{record.satellites_in_use}</Text>
          </View>
          {record.speed_kmh !== undefined && (
            <Text style={[styles.figure, styles.strong, tabular]}>
              {record.speed_kmh.toFixed(0)} km/h
            </Text>
          )}
          {heading !== null && (
            <View style={styles.row}>
              {/* The icon points up-right at rest, so 45° off its drawn direction is north. */}
              <View style={{ transform: [{ rotate: `${heading - 45}deg` }] }}>
                <Navigation size={16} color="#ffffff" />
              </View>
              <Text style={[styles.figure, styles.strong, tabular]}>
                {compassPoint(heading)} {heading.toFixed(0)}°
              </Text>
            </View>
          )}
        </View>
      )}
    </Glass>
  )
}

/**
 * With no van position, says why: the van's GPS has not had a fix yet, or the van has no GPS at all,
 * when the map shows this phone instead and offers its permission flow at the point of need.
 */
function PositionNotice({
  status,
  requestPermission,
  record,
  phone,
}: Pick<PositionState, 'status' | 'requestPermission' | 'phone'> & { record: Gps | undefined }) {
  const blocked = status?.status === 'denied' && !status.canAskAgain
  const canRequest =
    status !== null &&
    (status.status === 'undetermined' || (status.status === 'denied' && status.canAskAgain))
  const finding = status?.status === 'granted' && phone === null
  return (
    <Glass style={[styles.readout, styles.notice]}>
      <MapPin size={16} color={record ? '#ffffff' : '#ef4444'} />
      <View style={styles.noticeText}>
        <Text style={styles.place}>{record ? 'No GPS fix yet' : 'This van has no GPS'}</Text>
        {record ? (
          <Text style={styles.detail}>
            Tracking {record.satellites_in_use} satellite(s), waiting for a fix.
          </Text>
        ) : (
          <Text style={styles.detail}>
            {phone
              ? "Showing this phone's position."
              : finding
                ? "Finding this phone's position…"
                : "Turn on this phone's location to see where you are."}
          </Text>
        )}
        {!record && blocked && <Text style={styles.detail}>Location is off for this app</Text>}
        {!record && blocked ? (
          <Button size="sm" onPress={() => void Linking.openSettings()}>
            Open settings
          </Button>
        ) : !record && canRequest ? (
          <Button size="sm" onPress={() => void requestPermission().catch(() => {})}>
            Use this phone&apos;s location
          </Button>
        ) : null}
      </View>
    </Glass>
  )
}

export interface VanMapProps {
  /**
   * `page` is the full map: it fills its parent and can be dragged and pinched. `card` is the Start
   * tab's widget: it sits in a scrolling page, so it stays still (the page scrolls under the
   * finger) and offers a button to open the full map.
   */
  variant: 'page' | 'card'
  /** The card's button to the full map. */
  onExpand?: () => void
}

/** How often the van's age is re-read with no bus traffic: often enough for the 2-minute threshold. */
const AGE_TICK_MS = 15_000

/**
 * Reads the Live van and hands the map only what it draws, as plain values, so a message about
 * anything else (a battery, a tank) does not re-render it: `VanMapView` is memoised on these. The
 * van is the subject: its live fix, else its last known position (hub ADR 0038; this phone's cache
 * while the hub is unreachable), drawn greyed with how long ago it was seen.
 */
export function VanMap(props: VanMapProps) {
  // The first complete GPS record (a single receiver per hub), and the tilt, absent while its
  // Driver is offline: the van stays level.
  const { gps, tilt, vanDetails } = useLiveVan()
  const now = useNow(AGE_TICK_MS).getTime()
  const bus = vanPosition(gps, now)
  const cached = useVanPositionCache(bus)
  const van = mapVan(bus, cached)
  const live = van !== null && !van.stale
  // Pitch, course and speed describe the van now: a last known position has none of them.
  const { pitch } = tiltReading(live ? tilt.record : undefined)
  // The van pitches to the nearest half degree: a sensor's noise below that, redrawn at every
  // message, cost the Start tab more than any other widget.
  const shownPitch = pitch === null ? null : Math.round(pitch * 2) / 2
  const { mapTheme } = usePreferences()
  const position = usePosition()
  return (
    <VanMapView
      {...props}
      {...position}
      record={gps?.record}
      live={live}
      vanLatitude={van?.latitude}
      vanLongitude={van?.longitude}
      lastSeen={van === null || live ? undefined : lastSeenText(van.fixedAt, now)}
      vanHasGps={gps !== undefined || cached !== null}
      pitch={shownPitch}
      vanColor={vanDetails.color}
      mapTheme={mapTheme}
    />
  )
}

const VanMapView = memo(function VanMapView({
  variant,
  onExpand,
  record,
  live,
  vanLatitude,
  vanLongitude,
  lastSeen,
  vanHasGps,
  pitch,
  vanColor,
  mapTheme,
  phone,
  status,
  requestPermission,
}: VanMapProps &
  PositionState & {
    record: Gps | undefined
    live: boolean
    vanLatitude: number | undefined
    vanLongitude: number | undefined
    lastSeen: string | undefined
    vanHasGps: boolean
    pitch: number | null
    vanColor: string
    mapTheme: MapThemeChoice
  }) {
  const { connection } = useSession()
  const { isDark } = useTheme()
  const isCard = variant === 'card'
  // The full page runs to the screen's bottom edge: keep the readout off the gesture bar.
  const insets = useSafeAreaInsets()
  const bottomInset = isCard ? 0 : insets.bottom
  // …and runs up under a see-through app bar: keep the buttons below it.
  const overlayTop = useOverlayTop()
  const topInset = isCard ? 0 : overlayTop
  const mapRef = useRef<MapRef>(null)
  const cameraRef = useRef<CameraRef>(null)

  const hasVan = vanLatitude !== undefined && vanLongitude !== undefined
  const heading = live && record ? headingDeg(record.course_deg, record.speed_kmh) : null

  // The basemap is the hub's own (`/maps/` beside the dashboard), behind the same login.
  const origin = connection?.target.kind === 'hub' ? connection.target.origin : null
  const cookie = connection?.cookie
  const theme = resolveMapTheme(mapTheme, isDark)
  // Memoised: built per render, MapLibre would reload the style on every GPS message.
  const style = useMemo(
    () => (origin ? basemapStyle(origin, theme) : emptyBasemapStyle(theme)),
    [origin, theme],
  )

  // Where the map opens, decided once (`mapOpening`): the van, else this phone for a van with no
  // GPS at all, else the map file's own centre. Later movement leaves the map still; the van's
  // first appearance, or the file's centre once read, centres it once.
  const [opening] = useState(() =>
    mapOpening({
      van: hasVan ? { latitude: vanLatitude, longitude: vanLongitude } : null,
      vanHasGps,
      phone,
      fileCentre: null,
    }),
  )
  const fileCentre = usePmtilesCentre(origin, opening.on === 'default' && !hasVan)
  const onVan = useRef(opening.on === 'van')
  const onFile = useRef(false)
  const onPhone = useRef(opening.on === 'phone')
  const phoneLatitude = phone?.latitude
  const phoneLongitude = phone?.longitude
  // The native camera drops moves until the style has loaded: hold the first centring till then.
  const [styleLoaded, setStyleLoaded] = useState(false)
  useEffect(() => {
    if (!styleLoaded || onVan.current) return
    if (vanLatitude !== undefined && vanLongitude !== undefined) {
      onVan.current = true
      cameraRef.current?.easeTo({ center: [vanLongitude, vanLatitude], zoom: ZOOM, duration: 600 })
    } else if (
      // A van with no GPS at all: the phone's first position, which usually arrives after opening.
      !vanHasGps &&
      !onPhone.current &&
      phoneLatitude !== undefined &&
      phoneLongitude !== undefined
    ) {
      onPhone.current = true
      cameraRef.current?.easeTo({
        center: [phoneLongitude, phoneLatitude],
        zoom: ZOOM,
        duration: 600,
      })
    } else if (fileCentre && opening.on === 'default' && !onFile.current) {
      onFile.current = true
      cameraRef.current?.easeTo({
        center: [fileCentre.longitude, fileCentre.latitude],
        zoom: ZOOM,
        duration: 600,
      })
    }
  }, [
    styleLoaded,
    vanLatitude,
    vanLongitude,
    vanHasGps,
    phoneLatitude,
    phoneLongitude,
    fileCentre,
    opening.on,
  ])
  // The centre button returns to the van; only a van with no position at all hands it the phone.
  const target = hasVan ? { latitude: vanLatitude, longitude: vanLongitude } : (phone ?? null)

  const [failed, setFailed] = useState(false)
  const [creditsOpen, setCreditsOpen] = useState(false)
  const zoomBy = (delta: number) => {
    void mapRef.current
      ?.getZoom()
      .then((zoom) => cameraRef.current?.zoomTo(zoom + delta, { duration: 200 }))
  }

  return (
    <View style={[styles.map, isCard && styles.card]}>
      <MapCanvas
        mapRef={mapRef}
        cameraRef={cameraRef}
        opening={opening}
        mapStyle={style}
        isCard={isCard}
        onFailed={setFailed}
        onStyleLoaded={setStyleLoaded}
        vanLatitude={vanLatitude}
        vanLongitude={vanLongitude}
        stale={!live}
        phoneLatitude={phone?.latitude}
        phoneLongitude={phone?.longitude}
        accuracy={phone?.accuracy ?? null}
        heading={heading}
        pitch={pitch}
        vanColor={vanColor}
      />

      {origin === null ? (
        <Glass status style={[styles.topNotice, styles.notice, { top: 12 + topInset }]}>
          <MapIcon size={16} color="#ffffff" />
          <View style={styles.noticeText}>
            <Text style={styles.place}>No offline map on this connection</Text>
            <Text style={styles.detail}>
              The map is served by the hub. Sign in with the hub&apos;s address to see it.
            </Text>
          </View>
        </Glass>
      ) : cookie === undefined || failed ? (
        <Glass status style={[styles.topNotice, styles.notice, { top: 12 + topInset }]}>
          <MapIcon size={16} color="#ffffff" />
          <View style={styles.noticeText}>
            <Text style={styles.place}>Offline map unavailable</Text>
            <Text style={styles.detail}>
              {cookie === undefined
                ? 'Sign out and in again to let the map read it from the hub.'
                : 'The hub has no readable maps/basemap.pmtiles.'}
            </Text>
          </View>
        </Glass>
      ) : null}

      <View style={[styles.topLeft, { top: 12 + topInset }]}>
        <MapButton
          icon={LocateFixed}
          label={hasVan || target === null ? 'Centre on van' : 'Centre on your phone'}
          disabled={target === null}
          onPress={() => {
            if (target === null) return
            cameraRef.current?.easeTo({
              center: [target.longitude, target.latitude],
              zoom: ZOOM,
              duration: 500,
            })
          }}
        />
        {isCard && onExpand && (
          <MapButton icon={Maximize2} label="Open the map" onPress={onExpand} />
        )}
      </View>
      <View style={[styles.topRight, { top: 12 + topInset }]}>
        <MapButton icon={Plus} label="Zoom in" onPress={() => zoomBy(1)} />
        <MapButton icon={Minus} label="Zoom out" onPress={() => zoomBy(-1)} />
      </View>

      <View style={[styles.bottomRight, { bottom: 10 + bottomInset }]}>
        <MapButton icon={Info} label="Map credits" onPress={() => setCreditsOpen(true)} />
      </View>
      {/* The tiles are ODbL: this credit is a licence condition, so the button stays. */}
      <Dialog isOpen={creditsOpen} onOpenChange={setCreditsOpen}>
        <Dialog.Portal>
          <Dialog.Overlay />
          <Dialog.Content>
            <View className="mb-5 gap-1.5">
              <Dialog.Title>Map credits</Dialog.Title>
              <Dialog.Description>
                {MAP_CREDITS.map((credit) => `${credit.name} (${credit.licence})`).join(', ')}.
              </Dialog.Description>
            </View>
            <View className="flex-row flex-wrap justify-end gap-3">
              {MAP_CREDITS.map(({ name, url }) =>
                url === undefined ? null : (
                  <Button
                    key={name}
                    variant="outline"
                    size="sm"
                    onPress={() => void Linking.openURL(url)}
                  >
                    {creditLinkLabel(url)}
                  </Button>
                ),
              )}
              <Button size="sm" onPress={() => setCreditsOpen(false)}>
                Close
              </Button>
            </View>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog>

      <View style={[styles.bottom, { bottom: 10 + bottomInset }]} pointerEvents="box-none">
        {vanLatitude !== undefined && vanLongitude !== undefined ? (
          <Readout
            latitude={vanLatitude}
            longitude={vanLongitude}
            record={live ? record : undefined}
            heading={heading}
            lastSeen={lastSeen}
          />
        ) : (
          <PositionNotice
            status={status}
            requestPermission={requestPermission}
            record={record}
            phone={phone}
          />
        )}
      </View>
    </View>
  )
})
/**
 * MapLibre's view and the van on it. Memoised apart from the overlays: each render diffs the
 * native view's props, so it redraws only when the van moves, turns or pitches.
 */
const MapCanvas = memo(function MapCanvas({
  mapRef,
  cameraRef,
  opening,
  mapStyle,
  isCard,
  onFailed,
  onStyleLoaded,
  vanLatitude,
  vanLongitude,
  stale,
  phoneLatitude,
  phoneLongitude,
  accuracy,
  heading,
  pitch,
  vanColor,
}: {
  mapRef: RefObject<MapRef | null>
  cameraRef: RefObject<CameraRef | null>
  opening: LatLng
  mapStyle: ComponentProps<typeof MapView>['mapStyle']
  isCard: boolean
  onFailed: (failed: boolean) => void
  onStyleLoaded: (loaded: boolean) => void
  vanLatitude: number | undefined
  vanLongitude: number | undefined
  /** A last known position, not a live fix: the van is drawn greyed. */
  stale: boolean
  phoneLatitude: number | undefined
  phoneLongitude: number | undefined
  /** The phone position's accuracy, in metres. */
  accuracy: number | null
  heading: number | null
  pitch: number | null
  vanColor: string
}) {
  const accuracyStyle: CircleLayerStyle = {
    // MapLibre circles are screen pixels: the radius is interpolated over zoom to stay in metres.
    circleRadius:
      accuracy === null || phoneLatitude === undefined
        ? 0
        : accuracyRadius(accuracy, phoneLatitude),
    circleColor: '#0485f7',
    circleOpacity: 0.15,
    circleStrokeColor: '#0485f7',
    circleStrokeOpacity: 0.6,
    circleStrokeWidth: 1,
  }
  return (
    <MapView
      ref={mapRef}
      // A texture, not a surface: it clips to the card's corners and scrolls with the page.
      androidView="texture"
      style={StyleSheet.absoluteFill}
      mapStyle={mapStyle}
      dragPan={!isCard}
      touchZoom={!isCard}
      doubleTapZoom={!isCard}
      touchRotate={false}
      touchPitch={false}
      logo={false}
      compass={false}
      // The native (i) opens an OS alert; `VanMap` draws its own button and dialog instead.
      attribution={false}
      onDidFailLoadingMap={() => onFailed(true)}
      onDidFinishLoadingStyle={() => {
        onFailed(false)
        onStyleLoaded(true)
      }}
    >
      <Camera
        ref={cameraRef}
        initialViewState={{ center: [opening.longitude, opening.latitude], zoom: ZOOM }}
      />
      {phoneLatitude !== undefined && phoneLongitude !== undefined && (
        <>
          {accuracy !== null && (
            <GeoJSONSource
              id="phone-accuracy"
              data={{
                type: 'Feature',
                properties: {},
                geometry: { type: 'Point', coordinates: [phoneLongitude, phoneLatitude] },
              }}
            >
              <Layer id="phone-accuracy-ring" type="circle" style={accuracyStyle} />
            </GeoJSONSource>
          )}
          <Marker id="phone" lngLat={[phoneLongitude, phoneLatitude]} anchor="top">
            <View style={styles.phoneMarker}>
              <View style={styles.phoneDot} />
              <Text style={styles.phoneLabel}>Your phone</Text>
            </View>
          </Marker>
        </>
      )}
      {vanLatitude !== undefined && vanLongitude !== undefined && (
        // Wheels on the ground at the position: bottom-centre. Drawn after the phone, on top of it.
        <Marker id="van" lngLat={[vanLongitude, vanLatitude]} anchor="bottom">
          <VanArt heading={heading} pitch={pitch} color={vanColor} stale={stale} />
        </Marker>
      )}
    </MapView>
  )
})

const styles = StyleSheet.create({
  map: { flex: 1, overflow: 'hidden', backgroundColor: '#262830' },
  card: { flex: 0, height: 320 },
  glass: {
    borderRadius: radius.xl,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  topLeft: { position: 'absolute', top: 12, left: 12, gap: 8 },
  topRight: { position: 'absolute', top: 12, right: 12, gap: 8 },
  // Clear of the buttons either side.
  topNotice: { position: 'absolute', top: 12, left: 68, right: 68 },
  bottomRight: { position: 'absolute', right: 12 },
  bottom: { position: 'absolute', left: 10, right: 10, alignItems: 'flex-start' },
  readout: {
    // Leaves the credits button its corner.
    maxWidth: '82%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 6,
  },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  noticeText: { flexShrink: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  figures: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  place: { color: '#ffffff', fontSize: 14, fontWeight: '500' },
  detail: { color: 'rgba(255,255,255,0.7)', fontSize: 12 },
  figure: { color: '#ffffff', fontSize: 14 },
  strong: { fontWeight: '600' },
  fix: { borderRadius: radius['2xl'], paddingHorizontal: 8, paddingVertical: 2 },
  fixText: { fontSize: 12, fontWeight: '600' },
  // The annotation's top is the dot's top: lift it by its radius to centre the dot on the fix.
  phoneMarker: { alignItems: 'center', transform: [{ translateY: -8 }] },
  phoneDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#0485f7',
    borderWidth: 3,
    borderColor: '#ffffff',
  },
  phoneLabel: {
    marginTop: 4,
    overflow: 'hidden',
    borderRadius: radius.xl,
    backgroundColor: 'rgba(0,0,0,0.65)',
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '500',
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
})
