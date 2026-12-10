// `@renewvan/core/map`: the basemap as a MapLibre style, Protomaps vector tiles from the hub's
// local PMTiles archive, in a light or dark flavor. The style is MapLibre's own style-spec type,
// which both maplibre-gl (dashboard) and MapLibre React Native (mobile) take. Also the map's data
// credits and the place-name lookup (Nominatim URL, ~110 m cell, response parser); each app keeps
// its own fetch.

export {
  BASEMAP_PMTILES_PATH,
  BASEMAP_SOURCE_ID,
  DEFAULT_CENTRE,
  VAN_ZOOM,
  basemapStyle,
  emptyBasemapStyle,
  type MapTheme,
} from './mapStyle'
export { MAP_CREDITS, creditLinkLabel, type MapCredit } from './credits'
export { parsePlaceName, placeCell, reverseGeocodeUrl } from './placeName'
export {
  PMTILES_HEADER_BYTES,
  mapOpening,
  pmtilesCentre,
  type LatLng,
  type MapOpening,
} from './opening'
export {
  DEFAULT_MAP_THEME,
  MAP_THEME_CHOICES,
  MAP_THEME_HINTS,
  MAP_THEME_LABELS,
  parseMapThemeChoice,
  resolveMapTheme,
  type MapThemeChoice,
} from './theme'
