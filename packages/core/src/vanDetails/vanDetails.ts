/**
 * The van's details: free text the owner types in Settings, shared by every client through the hub
 * (`renewvan/hub/van`, hub ADR 0036; the Live van's `vanDetails`). Not the Live van's readings,
 * which are what the bus says about the van right now. Every field is a string, empty until filled in: `kms` is kept as typed (with
 * the owner's own separators or unit) because nothing computes with it.
 */
export interface VanDetails {
  name: string
  brand: string
  model: string
  kms: string
  plate: string
  /** The van's colour on the map, `#rrggbb`; empty is the theme accent (the default blue). */
  color: string
}

/** The text fields in the order Settings shows them. */
export const VAN_FIELDS: readonly Exclude<keyof VanDetails, 'color'>[] = [
  'name',
  'brand',
  'model',
  'kms',
  'plate',
]

export const VAN_LABELS: Record<keyof VanDetails, string> = {
  name: 'Name',
  brand: 'Brand',
  model: 'Model',
  kms: 'Kms.',
  plate: 'Plate',
  color: 'Colour',
}

/**
 * Swatches Settings offers beside the default blue and a typed hex. These are the owner's choice of
 * paint for their van's map marker, not the brand's palette, so they live here and not in
 * `@renewvan/brand`.
 */
export const VAN_COLOR_PRESETS: readonly string[] = [
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#a855f7',
  '#ec4899',
  '#e5e7eb',
  '#1f2937',
]

export const HEX_COLOR = /^#[0-9a-f]{6}$/i

export const EMPTY_VAN_DETAILS: VanDetails = {
  name: '',
  brand: '',
  model: '',
  kms: '',
  plate: '',
  color: '',
}

/**
 * The details out of whatever was stored. Field by field, so an edited or older value with a wrong
 * type reads as empty for that field alone instead of discarding the rest, and a colour that is
 * not `#rrggbb` is dropped.
 */
export function readVanDetails(stored: unknown): VanDetails {
  if (typeof stored !== 'object' || stored === null) return EMPTY_VAN_DETAILS
  const record = stored as Record<string, unknown>
  const read = (key: keyof VanDetails) => {
    const value = record[key]
    return typeof value === 'string' ? value : ''
  }
  return {
    name: read('name'),
    brand: read('brand'),
    model: read('model'),
    kms: read('kms'),
    plate: read('plate'),
    color: HEX_COLOR.test(read('color')) ? read('color') : '',
  }
}

/** The hub's limit on a text detail (`hub-van-details.schema.json`). */
export const VAN_DETAIL_MAX = 64

/**
 * What to send for a detail as typed: trimmed and cut to the hub's limit, and `null` (clear it)
 * when nothing is left. The hub refuses an empty, padded or too long detail whole. The limit counts
 * characters (code points), as the hub's schema does, not UTF-16 units: a cut by `slice` could
 * split an emoji and leave half of it, which the hub would refuse.
 */
export function vanDetailValue(typed: string): string | null {
  const value = Array.from(typed.trim()).slice(0, VAN_DETAIL_MAX).join('').trimEnd()
  return value === '' ? null : value
}

/**
 * The details a client kept on its own before they were shared, to send to the hub once: only
 * while the hub has published its details (`shared` not null) and none is filled in, so the first
 * client to upgrade carries the owner's typing over and no client overwrites the van the others
 * already see. Filled-in details only, each as `vanDetailValue` would send it.
 */
export function localVanDetailsToShare(
  local: VanDetails,
  shared: VanDetails | null,
): [keyof VanDetails, string][] {
  if (shared === null) return []
  const fields = Object.keys(EMPTY_VAN_DETAILS) as (keyof VanDetails)[]
  if (fields.some((field) => shared[field] !== '')) return []
  return fields.flatMap((field): [keyof VanDetails, string][] => {
    const value = vanDetailValue(local[field])
    return value === null ? [] : [[field, value]]
  })
}
