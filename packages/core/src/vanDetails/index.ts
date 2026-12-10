// `@renewvan/core/vanDetails`: the van's details (name, plate, map colour) the owner types, shared
// through the hub (hub ADR 0036), and how they are read and sent. Not the Live van's readings
// (`@renewvan/core/van`).

export {
  EMPTY_VAN_DETAILS,
  HEX_COLOR,
  localVanDetailsToShare,
  readVanDetails,
  VAN_COLOR_PRESETS,
  VAN_DETAIL_MAX,
  VAN_FIELDS,
  VAN_LABELS,
  vanDetailValue,
  type VanDetails,
} from './vanDetails'
