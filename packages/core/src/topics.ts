// Every topic the clients read or write, declared once: the reducer matches the state topics and
// the Commands publish on their `/set`, so the two can never drift apart. The wire contract is the
// hub's (`hub/schema/*.schema.json`).

// Every topic's second segment is its kind: `entity`, `driver`, `hub` or `demo` (hub ADR 0039,
// contract 2). Anything else under `renewvan/` (the old layout) is ignored.

/** The real van's topic root; every host plugin (kiosk, tailscale, hub) lives here, always. */
export const REAL_ROOT = 'renewvan'
/**
 * The simulated van's namespace (hub `docs/demo-mode.md`), under the real root: the real layout
 * (`entity/…`, `driver/…`) one level down.
 */
export const DEMO_ROOT = `${REAL_ROOT}/demo`

/** What a client subscribes to: one wildcard, which already covers `renewvan/demo/#`. */
export const TOPIC_ALL = `${REAL_ROOT}/#`

/** A Command topic: the state topic it asks to change, plus `/set`. */
const set = (topic: string) => `${topic}/set`

/** The shared Demo switch: retained state, plus its `/set` Command. */
export const TOPIC_DEMO_ENABLED = `${DEMO_ROOT}/enabled`
export const TOPIC_DEMO_ENABLED_SET = set(TOPIC_DEMO_ENABLED)

// The hub plugin's retained status and shared settings. Host plugins: always on the real root,
// because the demo simulator does not simulate them.
export const TOPIC_HUB_STATUS = `${REAL_ROOT}/hub/status`
export const TOPIC_TAILSCALE = `${REAL_ROOT}/hub/tailscale/status`
export const TOPIC_ENTITY_ICONS = `${REAL_ROOT}/hub/icons`
export const TOPIC_ENTITY_ICONS_SET = set(TOPIC_ENTITY_ICONS)
export const TOPIC_PRIMARY_BATTERY = `${REAL_ROOT}/hub/primary-battery`
export const TOPIC_PRIMARY_BATTERY_SET = set(TOPIC_PRIMARY_BATTERY)
export const TOPIC_STARTER_BATTERY = `${REAL_ROOT}/hub/starter-battery`
export const TOPIC_STARTER_BATTERY_SET = set(TOPIC_STARTER_BATTERY)
/** The van's details, shared by every client (hub ADR 0036). */
export const TOPIC_VAN_DETAILS = `${REAL_ROOT}/hub/van`
export const TOPIC_VAN_DETAILS_SET = set(TOPIC_VAN_DETAILS)
export const TOPIC_RELAY_GROUPS = `${REAL_ROOT}/hub/relay-groups`
export const TOPIC_RELAY_GROUPS_SET = set(TOPIC_RELAY_GROUPS)
export const TOPIC_RELAY_GROUP_LIST = `${REAL_ROOT}/hub/relay-group-list`
export const TOPIC_RELAY_GROUP_LIST_SET = set(TOPIC_RELAY_GROUP_LIST)
export const TOPIC_RELAY_ORDER = `${REAL_ROOT}/hub/relay-order`
export const TOPIC_RELAY_ORDER_SET = set(TOPIC_RELAY_ORDER)
/** Winter mode (hub ADR 0033): the hub plugin's retained state, and Start winter mode. */
export const TOPIC_WINTER_MODE = `${REAL_ROOT}/hub/winter-mode`
export const TOPIC_WINTER_MODE_SET = set(TOPIC_WINTER_MODE)
/** The armed switch (hub ADR 0041): whether the hub pushes person Detections. */
export const TOPIC_ARMED = `${REAL_ROOT}/hub/armed`
export const TOPIC_ARMED_SET = set(TOPIC_ARMED)

/** The kiosk host plugin's namespace: a demo van still dims and sleeps the real screen. */
export const KIOSK_PREFIX = `${REAL_ROOT}/hub/kiosk/`
export const TOPIC_DISPLAY_POWER = `${KIOSK_PREFIX}display/power`
export const TOPIC_DISPLAY_POWER_SET = set(TOPIC_DISPLAY_POWER)
export const TOPIC_BRIGHTNESS = `${KIOSK_PREFIX}display/brightness`
export const TOPIC_BRIGHTNESS_SET = set(TOPIC_BRIGHTNESS)
export const TOPIC_AUTO_SLEEP_ENABLED = `${KIOSK_PREFIX}display/auto-sleep-enabled`
export const TOPIC_AUTO_SLEEP_ENABLED_SET = set(TOPIC_AUTO_SLEEP_ENABLED)
export const TOPIC_AUTO_SLEEP_TIMEOUT = `${KIOSK_PREFIX}display/auto-sleep-timeout-minutes`
export const TOPIC_AUTO_SLEEP_TIMEOUT_SET = set(TOPIC_AUTO_SLEEP_TIMEOUT)

/** The entity domains under a root: `<root>/entity/<domain>/<id>/<property>`. */
export const ENTITY_DOMAINS = [
  'tank',
  'relay',
  'battery',
  'solar',
  'charger',
  'router',
  'gps',
  'temperature',
  'tilt',
  'heater',
  'camera',
] as const
export type EntityDomain = (typeof ENTITY_DOMAINS)[number]

/** `<root>/entity/<domain>/<id>/<property>` on the real van: where entity Commands are published. */
export const entityTopic = (domain: EntityDomain, id: string, property: string) =>
  `${REAL_ROOT}/entity/${domain}/${id}/${property}`

// `<id>/<property>` is exactly two segments, so `<id>/name/set` and `<id>/unit/set` Command topics
// (three) never match.
const entityPattern = (root: string) =>
  new RegExp(`^${root}/entity/(${ENTITY_DOMAINS.join('|')})/([^/]+)/([^/]+)$`)
/** An entity state topic on each root; captures domain, id and property. */
export const ENTITY_PATTERN = { real: entityPattern(REAL_ROOT), demo: entityPattern(DEMO_ROOT) }

/** `<root>/driver/<key>/info` and `…/health` (hub ADR 0011); captures the key and which. */
const driverPattern = (root: string) => new RegExp(`^${root}/driver/([^/]+)/(info|health)$`)
export const DRIVER_PATTERN = { real: driverPattern(REAL_ROOT), demo: driverPattern(DEMO_ROOT) }

/**
 * Whether a Command may be sent. Demo state is read-only: while the switch is on, only kiosk
 * Commands, the Primary and Starter battery choices (shared hub settings of which battery every
 * client shows, not Commands to a Driver, so they work on the simulated van too), the van's details
 * (the real vehicle, which Demo mode does not simulate; hub ADR 0036), the armed switch (the real
 * hub's person alerts; hub ADR 0041) and the Demo switch itself go out, so a tap never switches the real van behind a simulated screen.
 */
export function commandAllowed(demoMode: boolean, topic: string): boolean {
  return (
    !demoMode ||
    topic.startsWith(KIOSK_PREFIX) ||
    topic === TOPIC_PRIMARY_BATTERY_SET ||
    topic === TOPIC_STARTER_BATTERY_SET ||
    topic === TOPIC_VAN_DETAILS_SET ||
    topic === TOPIC_ARMED_SET ||
    // The switch itself: how anyone leaves Demo mode.
    topic === TOPIC_DEMO_ENABLED_SET
  )
}
