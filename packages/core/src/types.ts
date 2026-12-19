// v0.1 device-model entity shapes, per hub/schema/*.schema.json. Tank
// mirrors hub schema v0.8 (level_marks_pct, hub ADR 0033; volume_since_full_l, volume_since_empty_l added
// as unconditional live fields; last_full_date/last_empty_date renamed to
// last_full_at/last_empty_at with full ISO-8601 timestamps; alarm_direction/
// alarm_threshold_pct/alarm_restore_pct added as retained identity fields,
// per docs/adr/0004 in hub -- see lib/tank-alarm.ts for how these replace
// the former hardcoded TANK_ALARM_CONFIGS mirror; level_pct_smoothed
// removed per docs/adr/0005 in hub -- TankCard shows raw level_pct;
// fill_rate_lpm/drain_rate_lpm removed per docs/adr/0006 in hub -- never
// consumed here, superseded by volume_since_full_l/volume_since_empty_l).
// Each entity is keyed by `id` (the topic's path segment, never a payload
// field) — see hub/CONTEXT.md's Entity/topic-convention terms.

import type { VanDetails } from './vanDetails'

export type FluidType = 'fresh_water' | 'grey_water' | 'black_water' | 'fuel' | 'lpg'
export type TankStatus = 'ok' | 'open_circuit' | 'short_circuit'
/** Hub-computed alarm state, per hub/schema/tank.schema.json. Optional on
 * the wire — tanks without alarm config configured never publish it. */
export type TankAlarmState = 'ok' | 'alarm'
/** Which side of the threshold triggers alarm; see alarm_threshold_pct. */
export type TankAlarmDirection = 'low' | 'high'

export interface Tank {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  fluid_type: FluidType
  capacity_l: number
  /** Raw sender reading. Alarms/thresholds, `tank-alarm.ts`'s severity
   * zones, and TankCard's displayed fill height/%/liters all key off
   * this — the Driver-facing number is the sender's actual reading. */
  level_pct: number
  /** The tank's Level marks (volume %, ascending), present only when it is read by Level
   * probes: `level_pct` is then a Stepped level, 0 or one of these, a lower bound, and
   * `volume_since_*` are always 0. Retained, hub ADR 0033. */
  level_marks_pct?: number[]
  status: TankStatus
  /** Net liters moved since the last committed full latch. */
  volume_since_full_l: number
  /** Net liters moved since the last committed empty latch. */
  volume_since_empty_l: number
  /** Degrees Celsius. Optional — only present if an NTC temperature sensor is configured for this tank. */
  temperature_c?: number
  alarm_state?: TankAlarmState
  /** Which side of alarm_threshold_pct triggers alarm. Retained/static,
   * published once at startup. Present under the same condition as
   * alarm_state (a tank with alarm configured). */
  alarm_direction?: TankAlarmDirection
  /** level_pct value that trips alarm_state to 'alarm' (inclusive). Retained/static. */
  alarm_threshold_pct?: number
  /** level_pct value that clears alarm_state back to 'ok' (inclusive); the
   * open band between alarm_threshold_pct and alarm_restore_pct is the
   * caution zone (see lib/tank-alarm.ts). Retained/static. */
  alarm_restore_pct?: number
  /** Most recent auto-detected sustained full crossing, ISO-8601 with local UTC offset. Optional — only present once the tank has latched full at least once. TankCard's footer date for fresh_water ("Last refilled"). */
  last_full_at?: string
  /** Most recent auto-detected sustained empty crossing, ISO-8601 with local UTC offset. Optional — only present once the tank has latched empty at least once. TankCard's footer date for grey/black_water/fuel/lpg ("Last emptied"). */
  last_empty_at?: string
}

/**
 * MQTT builds each entity up one property per retained message; between
 * the first message for an id and the last, the accumulated record is a
 * `Partial<Tank>`, not a `Tank` — even though the store's type says
 * otherwise (see `RenewvanBusState`). Consumers must check this before
 * treating a record as render-ready, or risk a crash on the still-partial
 * fields (e.g. `undefined.toFixed`).
 */
export function isCompleteTank(tank: Partial<Tank>): tank is Tank {
  return (
    tank.fluid_type !== undefined &&
    tank.capacity_l !== undefined &&
    tank.level_pct !== undefined &&
    tank.status !== undefined &&
    tank.volume_since_full_l !== undefined &&
    tank.volume_since_empty_l !== undefined
  )
}

export type ChargeState =
  | 'off'
  | 'low_power'
  | 'fault'
  | 'bulk'
  | 'absorption'
  | 'float'
  | 'storage'
  | 'equalize'
  | 'passthru'
  | 'inverting'
  | 'assisting'
  | 'sustain'
  | 'external_control'
  | 'discharging'
  | 'sustain_ess'
  | 'recharge'
  | 'scheduled_recharge'
  | 'unknown'

/**
 * Which battery of the van an instance measures (hub ADR 0037): a leisure battery (the living
 * area's bank; several may exist) or the starter battery (the engine's; one). Absent means leisure.
 */
export type BatteryKind = 'leisure' | 'starter'

/**
 * Battery per hub/schema/battery.schema.json. The four core measurements are
 * required of every leisure battery; the rest are optional because not every source
 * can supply them (a shunt has no temperature probe or charge stage), so a
 * consumer must tolerate their absence. A starter battery (`kind` `starter`) reports
 * only `voltage_v` and `voltage_alarm`: read it through {@link isStarterBattery}.
 */
export interface Battery {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  /** Absent means `leisure` (hub ADR 0037). */
  kind?: BatteryKind
  /** The Driver's low-voltage alarm on `voltage_v`; published by starter batteries. */
  voltage_alarm?: StarterAlarm
  soc_pct: number
  voltage_v: number
  current_a: number
  power_w: number
  temperature_c?: number
  time_to_go_s?: number
  /** Nominal and fuel-gauge capacity of the bank in amp-hours, when its source reports them (hub battery schema). */
  capacity_ah?: number
  remaining_ah?: number
  time_since_full_charge_s?: number
  /** Deprecated (hub ADR 0037): the van's starter battery, on the monitor's aux input (SmartShunt `VS`). */
  starter_voltage_v?: number
  /** The Driver's starter-battery alarm on `starter_voltage_v` (hub battery schema). */
  starter_voltage_alarm?: StarterAlarm
  charge_state?: ChargeState
  // BMS data (hub ADR 0022): every property is optional and may be absent.
  /** Per-cell volts, index i is cell i+1; `null` is a cell that could not be read (4 to 32). */
  cell_voltages_v?: (number | null)[]
  cell_voltage_max_v?: number
  cell_voltage_min_v?: number
  cell_voltage_delta_v?: number
  /** Index-aligned with `cell_voltages_v`; ignored when the lengths differ. */
  cell_balancing?: (boolean | null)[]
  /** One entry per temperature probe (up to 16); `null` is an unreadable probe. */
  temperatures_c?: (number | null)[]
  allow_charge?: boolean
  allow_discharge?: boolean
  /** `[]` is "reported, none active"; absent is "not reported". */
  protections?: BmsProtection[]
  charge_voltage_limit_v?: number
  charge_current_limit_a?: number
  discharge_current_limit_a?: number
}

/** The BMS protection vocabulary (`battery.schema.json`), in the schema's order. */
export const BMS_PROTECTIONS = [
  'cell_overvoltage',
  'cell_undervoltage',
  'pack_overvoltage',
  'pack_undervoltage',
  'charge_overtemperature',
  'charge_undertemperature',
  'discharge_overtemperature',
  'discharge_undertemperature',
  'charge_overcurrent',
  'discharge_overcurrent',
  'short_circuit',
  'internal_fault',
  'locked',
  'cell_imbalance',
  'overtemperature',
  'undertemperature',
  'other',
] as const

export type BmsProtection = (typeof BMS_PROTECTIONS)[number]

/** A starter battery instance (hub ADR 0037), never a leisure battery, whatever it reports. */
export function isStarterBattery(battery: Partial<Battery>): boolean {
  return battery.kind === 'starter'
}

/**
 * A complete leisure battery. Same partial-accumulation caveat as {@link isCompleteTank}. Checks
 * only the schema's required core: gating on the optional fields would hide a battery whose source
 * never publishes them (e.g. a SmartShunt). A starter battery is never one.
 */
export function isCompleteBattery(battery: Partial<Battery>): battery is Battery {
  return (
    !isStarterBattery(battery) &&
    battery.soc_pct !== undefined &&
    battery.voltage_v !== undefined &&
    battery.current_a !== undefined &&
    battery.power_w !== undefined
  )
}

/** A solar controller's own charge stage (`solar.schema.json`); a subset of {@link ChargeState}. */
export type SolarChargeState =
  | 'off'
  | 'fault'
  | 'bulk'
  | 'absorption'
  | 'float'
  | 'storage'
  | 'equalize'
  | 'external_control'
  | 'unknown'

/**
 * A non-solar charger's charge stage (`charger.schema.json`): the solar stages plus
 * `emergency_charge`, an Orion XS (firmware >= 1.15) running backwards to charge the starter battery
 * from the house battery, with negative `current_a` and `power_w`.
 */
export type ChargerChargeState = SolarChargeState | 'emergency_charge'

/**
 * The starter-battery alarm a Driver publishes next to the voltage it watches: `low` once that
 * voltage has stayed below the Driver's threshold for its hold time. Decided by the Driver, never
 * by the dashboard (hub charger/battery schemas).
 */
export type StarterAlarm = 'ok' | 'low'

/**
 * Solar charge controller per hub/schema/solar.schema.json, one record per controller. Only
 * `power_w` and `battery_voltage_v` are required of every source; cheap controllers omit the rest,
 * so a consumer must tolerate their absence. There is no array nameplate on the wire.
 */
export interface Solar {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  power_w: number
  battery_voltage_v: number
  battery_current_a?: number
  pv_voltage_v?: number
  pv_current_a?: number
  /** Energy harvested since the controller's own day boundary, in watt-hours. */
  yield_today_wh?: number
  /**
   * The controller's own daily energy log in watt-hours, newest first: index 0 is the current day
   * (equal to `yield_today_wh`), index 1 the previous day. Never padded, so it may be shorter than
   * the controller's maximum. `null` is a day with no data, distinct from `0` (a real day that
   * harvested nothing). See hub/schema/solar.schema.json.
   */
  yield_history_wh?: (number | null)[]
  charge_state?: SolarChargeState
}

/**
 * Same partial-accumulation caveat as {@link isCompleteTank}. Checks only the schema's required
 * core, so a controller that never publishes the optional fields still shows.
 */
export function isCompleteSolar(solar: Partial<Solar>): solar is Solar {
  return solar.power_w !== undefined && solar.battery_voltage_v !== undefined
}

export type ChargerSource = 'ac' | 'alternator' | 'dc' | 'unknown'

/**
 * Non-solar battery charger per hub/schema/charger.schema.json: an AC mains charger (Victron Blue
 * Smart IP22) or a DC-DC charger fed by the alternator. Only `voltage_v` is required of every
 * source. driver-venus publishes no `power_w`, so a consumer derives watts from voltage × current.
 */
export interface Charger {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  voltage_v: number
  current_a?: number
  power_w?: number
  input_voltage_v?: number
  /** Alternator chargers: the Driver's starter-battery alarm on `input_voltage_v` (hub charger schema). */
  input_voltage_alarm?: StarterAlarm
  source?: ChargerSource
  charge_state?: ChargerChargeState
}

/** Same partial-accumulation caveat as {@link isCompleteTank}: only the required `voltage_v`. */
export function isCompleteCharger(charger: Partial<Charger>): charger is Charger {
  return charger.voltage_v !== undefined
}

/**
 * GPS position fix per hub/schema/gps.schema.json. `fix_quality`/
 * `satellites_in_use`/`avg_snr_db` are unconditional (the latter absent
 * only before the device's first GSV sentence); every position/motion
 * field is present only once fix_quality !== 'no_fix' — see
 * `isCompleteGps` for the render-readiness check and `hasGpsFix` for
 * the separate "is there actually a position to plot" check.
 * `satellites` is the per-satellite detail behind `avg_snr_db` (hub ADR 0017).
 */
export type GpsFixQuality =
  | 'no_fix'
  | 'gps'
  | 'dgps'
  | 'pps'
  | 'rtk'
  | 'float_rtk'
  | 'estimated'
  | 'manual'
  | 'simulation'

export type GpsConstellation = 'gps' | 'glonass' | 'galileo' | 'beidou' | 'qzss' | 'other'

/**
 * One satellite in view. `snr_db`/`elevation_deg`/`azimuth_deg` are `null`, never 0, when the
 * receiver has no measurement for a satellite it knows of. `(constellation, prn)` identifies it.
 */
export interface GpsSatellite {
  constellation: GpsConstellation
  prn: number
  snr_db: number | null
  elevation_deg: number | null
  azimuth_deg: number | null
}

export interface Gps {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  fix_quality: GpsFixQuality
  satellites_in_use: number
  /** Mean C/N0 (dB-Hz) across tracked satellites; independent of
   * fix_quality. Absent only before the first GSV sentence is decoded. */
  avg_snr_db?: number
  /** Every satellite in view, any constellation; independent of fix_quality. Absent only before
   * the first GSV sentence is decoded; `[]` means GSV reported nothing in view. */
  satellites?: GpsSatellite[]
  latitude?: number
  longitude?: number
  altitude_m?: number
  hdop?: number
  speed_kmh?: number
  course_deg?: number
  /** ISO-8601 UTC timestamp of the fix, explicit +00:00 offset. */
  fix_time?: string
}

/** Same partial-accumulation caveat as {@link isCompleteTank} — but
 * unlike Tank, "complete" here only means the two truly unconditional
 * fields have arrived, not that a position exists yet (no_fix is a
 * valid, fully-formed state with every other field absent). */
export function isCompleteGps(gps: Partial<Gps>): gps is Gps {
  return gps.fix_quality !== undefined && gps.satellites_in_use !== undefined
}

/** True once a Gps record actually has a plottable position — separate
 * from isCompleteGps because 'no_fix' is itself a complete, valid state
 * with no coordinates. The numbers must be finite and in range: one
 * malformed retained message must not reach the map or the weather URL. */
export function hasGpsFix(gps: Gps): boolean {
  const { latitude, longitude } = gps
  return (
    gps.fix_quality !== 'no_fix' &&
    typeof latitude === 'number' &&
    typeof longitude === 'number' &&
    Number.isFinite(latitude) &&
    Number.isFinite(longitude) &&
    Math.abs(latitude) <= 90 &&
    Math.abs(longitude) <= 180
  )
}

export type TemperatureUnit = 'C' | 'F'
export type TemperatureStatus = 'ok' | 'no_reading' | 'disconnected'

/**
 * Temperature sensor per hub/schema/temperature.schema.json (1-Wire
 * DS18B20 probes + the Pi CPU, read by renewvan/driver-temperature).
 * `temperature_c` is ALWAYS Celsius on the wire; `unit` is only the
 * user's display preference, applied by lib/temperature.ts. While
 * `status` is not 'ok' the Driver stops republishing `temperature_c` but
 * the LAST retained value stays on the broker, so a reading must only
 * be shown when `status === 'ok'` (see {@link temperatureReading}).
 * Same partial-accumulation caveat as {@link isCompleteTank}.
 */
export interface TemperatureSensor {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  name: string
  unit: TemperatureUnit
  source: 'w1' | 'cpu'
  /** 1-Wire id; present only when source is 'w1'. */
  serial?: string
  temperature_c?: number
  status: TemperatureStatus
}

export type TiltStatus = 'ok' | 'sensor_error'

/**
 * Van inclination per hub/schema/tilt.schema.json (read by
 * renewvan/driver-tilt). Angles are in the van frame, already level-zeroed
 * by the Driver: `roll_deg` positive = left side down, `pitch_deg` positive
 * = nose up. While `status` is 'sensor_error' the Driver stops republishing
 * angles but the LAST retained values stay on the broker, so an angle must
 * only be shown when `status === 'ok'`. Same partial-accumulation caveat
 * as {@link isCompleteTank}.
 */
export interface Tilt {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  roll_deg: number
  pitch_deg: number
  status: TiltStatus
}

/**
 * One relay channel (hub `relay.schema.json`, ADR 0013). `state` means the output was commanded and
 * latched, NOT that the load is energised. It is optional because a relay can have a retained
 * `name` before its first `state`; a consumer treats a missing `state` as unknown.
 */
export interface Relay {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  state?: boolean
  name?: string
}

export type HeaterPhase =
  | 'off'
  | 'starting'
  | 'warming_up'
  | 'running'
  | 'standby'
  | 'shutting_down'
export type HeaterMode = 'heater_temperature' | 'external_temperature' | 'power'

/**
 * A fuel-fired space heater per hub/schema/heater.schema.json (ADR 0021; first source driver-autoterm).
 * Every field is optional: unknown is an empty retained payload, so an absent live field means the
 * heater cannot say (a stale link, a missing probe), never zero. `error_code` 0 means no fault and is
 * independent of `phase`. `commands_enabled` is the Driver's own switch: while it is not `true` every
 * command is ignored.
 */
export interface Heater {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  name?: string
  phase?: HeaterPhase
  status_code?: string
  error_code?: number
  /** Display name for a non-zero `error_code` (Autoterm's unified fault table); absent when unknown. */
  error_name?: string
  internal_temperature_c?: number
  heater_temperature_c?: number
  external_temperature_c?: number
  voltage_v?: number
  setpoint_c?: number
  power_level?: number
  mode?: HeaterMode
  runtime_s?: number
  fan_rpm?: number
  fuel_pump_hz?: number
  ventilating?: boolean
  /** Thermostat on: in a temperature mode the burner pauses (phase standby) above the setpoint. */
  thermostat?: boolean
  commands_enabled?: boolean
}

/**
 * A camera per hub/schema/camera.schema.json (ADR 0040; Driver driver-camera): what the clients
 * read to list it and play its streams through the hub's same-origin `/go2rtc`. `reachable` is the
 * camera's own answer, kept while its Driver is offline, so only trust it with that Driver online
 * (the Live van's `cameras`). Frigate's `person` and `motion` are not read here. The camera's device
 * page (hub#312) reads `ip`, `model`, the stream formats, `detecting` and `last_detection`.
 */
export interface Camera {
  driver: string
  name?: string
  /** Its van-LAN address, from the hub's `.env`. */
  ip?: string
  model?: string
  reachable: boolean
  /** go2rtc source name of the full-resolution stream (`ws01_main`). */
  stream_main: string
  /** go2rtc source name of the low-resolution stream (`ws01_sub`): tiles and stills. */
  stream_sub: string
  /** Absent while the camera isn't reachable. */
  stream_main_format?: StreamFormat
  stream_sub_format?: StreamFormat
  /** Whether Frigate's person detection is on; absent without Frigate. */
  detecting?: boolean
  last_detection?: CameraDetection
  /** Pan/tilt cameras only (the GP5): whole degrees, read back from the camera (hub#269). */
  pan_deg?: number
  tilt_deg?: number
  pan_max_deg?: number
  tilt_max_deg?: number
}

/** A camera stream's format (hub `camera.schema.json` stream_format): codecs in go2rtc's names. */
export interface StreamFormat {
  video: string
  width: number
  height: number
  /** Only when the stream states it. */
  fps?: number
  /** Null: the stream has no audio. */
  audio: string | null
}

/** A camera's most recent person sighting (hub CONTEXT.md "Detection"). */
export interface CameraDetection {
  id: string
  label: string
  /** UTC, ISO-8601. */
  started_at: string
  /** Null while it is ongoing. */
  ended_at: string | null
  snapshot: string
  clip: string
}

/** Whether a camera's record has everything needed to list and play it. */
export function isCompleteCamera(c: Partial<Camera>): c is Camera {
  return (
    typeof c.driver === 'string' &&
    typeof c.reachable === 'boolean' &&
    typeof c.stream_main === 'string' &&
    typeof c.stream_sub === 'string'
  )
}

export type NetworkType = '2g' | '3g' | 'lte' | 'nr' | 'unknown'

/**
 * Router entity per hub/schema/router.schema.json (the cellular uplink).
 * Same partial-accumulation caveat as {@link Tank}: between the first and
 * last retained message for an id, records in `RenewvanBusState.routers`
 * are `Partial<Router>` — but deliberately NO isCompleteRouter guard:
 * consumers degrade (the header connection icon renders checking/— for
 * missing fields rather than crashing or hiding).
 */
export interface Router {
  /** Key of the owning Driver (`renewvan/driver/<driver>/info`); absent on a legacy publisher. */
  driver?: string
  /** Human label of the instance, when its Driver publishes one. */
  name?: string
  signal_rsrp_dbm: number
  signal_rsrq_db: number
  signal_sinr_db: number
  signal_rssi_dbm: number
  /** Raw PLMN string (e.g. '26203'); carrier-name mapping is presentation, elsewhere. */
  operator: string
  network_type: NetworkType
  uptime_s: number
  data_used_month_tx_b: number
  data_used_month_rx_b: number
}

export type DriverHealth = 'online' | 'offline'

/**
 * The retained `renewvan/driver/<driver>/info` payload (hub `driver-info.schema.json`): the Driver's manifest
 * plus its build-stamped `version` and optional `board_serial` and `ip`. `publishes` is optional here
 * only because the dashboard's structural check requires it to be a list of strings *if present*.
 */
export interface DriverInfo {
  driver: string
  product: string
  /** Where the Driver's code lives: an http(s) URL, normally its repo. */
  source: string
  version: string
  publishes?: string[]
  manufacturer?: string
  board_serial?: string
  /** The Board's own IPv4 address as of the Driver's last connect; only Drivers with an address of their own publish it. */
  ip?: string
  /** The relay id of this board's Hub power channel (hub ADR 0033); only the board that powers the hub. */
  hub_power?: string
}

/** What the bus has said about one Driver: its retained info and its retained health, each optional. */
export interface DriverRecord {
  info?: DriverInfo
  health?: DriverHealth
  /** When this client saw `health` turn `offline` (ms): absent while it is not offline. */
  offlineSince?: number
}

/** Live state of the renewvan bus, keyed by entity id within each domain. */
export interface RenewvanBusState {
  tanks: Record<string, Tank>
  batteries: Record<string, Battery>
  relays: Record<string, Relay>
  solar: Record<string, Solar>
  chargers: Record<string, Charger>
  routers: Record<string, Router>
  gps: Record<string, Gps>
  temperatures: Record<string, TemperatureSensor>
  tilt: Record<string, Tilt>
  heaters: Record<string, Heater>
  cameras: Record<string, Partial<Camera>>
  /** Epoch ms of the newest router property per id — feeds the connection
   * icon's staleness rule (health offline OR older than 180 s = offline;
   * see lib/connection.ts). */
  routerUpdatedAt: Record<string, number>
  /** Every Driver that has published `info` or `health`, keyed by its `<driver>` topic segment. */
  drivers: Record<string, DriverRecord>
}

export const emptyRenewvanBusState: RenewvanBusState = {
  tanks: {},
  batteries: {},
  relays: {},
  solar: {},
  chargers: {},
  routers: {},
  gps: {},
  temperatures: {},
  tilt: {},
  heaters: {},
  cameras: {},
  routerUpdatedAt: {},
  drivers: {},
}

// The bus-level shapes: what the clients read besides the entities (host plugins, shared hub
// settings, the Demo mode flag) and the connection they read it over.

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected'
/** The router Driver's retained health: the connection icon's first input. */
export type RouterHealth = DriverHealth

/**
 * The hub plugin's retained status (hub `hub-status.schema.json`): the Pi's own local-network
 * address, read from the Pi itself, so it is there whether or not a router Driver is installed,
 * and the hub version the Pi was deployed from.
 */
export interface HubStatus {
  ip: string | null
  hostname: string | null
  /**
   * The deployed hub version (`v0.4.0`, `dev`). Absent when the Pi still runs a hub plugin from
   * before the field existed: the schema requires it, but dropping the whole status for that would
   * hide the hub's address until the next deploy.
   */
  version?: string
  /**
   * The dashboard (the kiosk's app) deployed on the Pi: the image tag `bin/deploy.sh` stamped
   * (`v0.38.0`). Absent when the hub never stamped one (`null` on the wire) or its plugin predates
   * the field. The kiosk knows its own build; this is how a phone learns it.
   */
  dashboardVersion?: string
}

/** The Tailscale plugin's retained status (hub `tailscale-status.schema.json`). */
export interface TailscaleStatus {
  enabled: boolean
  connected: boolean
  ip: string | null
  hostname: string | null
  peers: number
}

export type DisplayPower = 'on' | 'off' | null
export type AutoSleepTimeoutMinutes = 1 | 5 | 15 | 30
export const AUTO_SLEEP_TIMEOUT_CHOICES: readonly AutoSleepTimeoutMinutes[] = [1, 5, 15, 30]

/**
 * The kiosk's display as its host plugin reports it (`renewvan/hub/kiosk/display/*`). Each is null
 * until its retained topic arrives: a van with no kiosk plugin never publishes them, and a control
 * for a value nobody reported stays disabled.
 */
export interface KioskDisplay {
  power: DisplayPower
  /** 0 to 100. */
  brightness: number | null
  autoSleepEnabled: boolean | null
  autoSleepTimeoutMinutes: AutoSleepTimeoutMinutes | null
}

/** Everything the bus has said, for both the real van and the simulated one. */
export interface BusData {
  real: RenewvanBusState
  demo: RenewvanBusState
  /** The shared Demo mode flag (`renewvan/demo/enabled`): true while every client reads the simulated van. */
  demoMode: boolean
  /** The Pi's own address (`renewvan/hub/status`); null until the retained topic arrives. */
  hubStatus: HubStatus | null
  tailscale: TailscaleStatus | null
  /** The kiosk host plugin's display; on the real root even in Demo mode (it is not simulated). */
  kiosk: KioskDisplay
  /**
   * The shared entity icons (`renewvan/hub/icons`): `<entity>/<id>` to a lucide component name.
   * Empty until the retained topic arrives.
   */
  entityIcons: Record<string, string>
  /**
   * The shared Primary battery choice (`renewvan/hub/primary-battery`): `auto` or a battery
   * instance id; null until the retained topic arrives (or while it holds anything else), which
   * reads as `auto`.
   */
  primaryBattery: string | null
  /**
   * The shared Starter battery choice (`renewvan/hub/starter-battery`, hub ADR 0037): `auto` or a
   * starter battery instance id; null until the retained topic arrives, which reads as `auto`.
   */
  starterBattery: string | null
  /**
   * The shared relay groups (`renewvan/hub/relay-groups`): relay id to group name. Empty until the
   * retained topic arrives, which reads as every relay Unassigned.
   */
  relayGroups: Record<string, string>
  /**
   * The shared list of relay groups on offer (`renewvan/hub/relay-group-list`), in display order;
   * null until the retained topic arrives (an older hub plugin never publishes it).
   */
  relayGroupList: string[] | null
  /**
   * The shared order of relay channels inside a group card (`renewvan/hub/relay-order`): relay ids,
   * first to last. Empty until the retained topic arrives, which reads as every relay sorted by id.
   */
  relayOrder: string[]
  /**
   * The van's details (`renewvan/hub/van`, hub ADR 0036): what the owner typed about the vehicle,
   * shared by every client. Null until the retained topic arrives (an older hub plugin never
   * publishes it); every detail empty when the hub has none filled in.
   */
  vanDetails: VanDetails | null
  /**
   * Winter mode (`renewvan/hub/winter-mode`, hub ADR 0033): true once the hub is powering off for
   * the winter. Null until the retained topic arrives (or while it holds anything else).
   */
  winterMode: boolean | null
  /**
   * The armed switch (`renewvan/hub/armed`, hub ADR 0041): whether the hub pushes person
   * Detections. Null until the retained topic arrives; the hub reads that as armed.
   */
  armed: boolean | null
}
