import type { Heater, HeaterMode, HeaterPhase, TemperatureSensor } from '../types'

export const PHASE_LABELS: Record<HeaterPhase, string> = {
  off: 'Off',
  starting: 'Starting',
  warming_up: 'Warming up',
  running: 'Running',
  standby: 'Standby',
  shutting_down: 'Shutting down',
}

export const MODE_LABELS: Record<HeaterMode, string> = {
  heater_temperature: 'Internal sensor',
  external_temperature: 'External sensor',
  power: 'Fixed power',
}

/** The two sensors a temperature mode can read; the hub's `mode` also carries Power (hub ADR 0021). */
export type HeaterSensor = Exclude<HeaterMode, 'power'>
export const HEATER_SENSORS: readonly HeaterSensor[] = [
  'heater_temperature',
  'external_temperature',
]

/**
 * What the heater does, as the Autoterm Comfort Control panel names it (manual §3.3-3.4). The hub's
 * `mode` is only Power or Temperature, with the temperature sensor folded in. Thermostat is a
 * temperature mode with the hub's `thermostat` on (the burner pauses above the setpoint, phase
 * `standby`; bench-verified 2026-11-13). Ventilation is a fan-only start (`ventilating/set`), not a
 * `mode`. The panel's Heat + ventilation is not offered: no heater byte for it was found
 * (driver-autoterm README, bench 2026-11-13).
 */
export type OperatingMode = 'power' | 'temperature' | 'ventilation' | 'thermostat'
export const OPERATING_MODES: readonly { key: OperatingMode; label: string }[] = [
  { key: 'power', label: 'Power' },
  { key: 'temperature', label: 'Temperature' },
  { key: 'thermostat', label: 'Thermostat' },
  { key: 'ventilation', label: 'Ventilation' },
]

/**
 * The operating mode the heater reports: fan-only wins, else Power, else Thermostat or Temperature
 * from `mode` and `thermostat`.
 */
export function operatingMode(heater: Heater): OperatingMode | undefined {
  if (heater.ventilating === true) return 'ventilation'
  if (heater.mode === undefined) return undefined
  if (heater.mode === 'power') return 'power'
  return heater.thermostat === true ? 'thermostat' : 'temperature'
}

/**
 * Why a switch from `from` to `to` cannot happen while the heater is on, as the sentence for the
 * "stop first?" prompt, or nothing when it can. Comfort Control manual §3.3-3.4: "It is impossible
 * to switch to any of heating modes while heater is operating in ventilation mode" and the other
 * way round, so the heater has to be stopped first. Switching between heating modes, or any switch
 * with the heater off, is fine.
 */
export function modeSwitchBlock(
  heater: Heater,
  from: OperatingMode | undefined,
  to: OperatingMode,
): string | undefined {
  const on = heater.phase !== undefined && heater.phase !== 'off'
  if (!on || from === undefined || from === to) return undefined
  if (from === 'ventilation') {
    return 'The heater is running in ventilation mode and cannot switch to a heating mode while ventilating.'
  }
  if (to === 'ventilation') {
    return 'The heater is running in a heating mode and cannot switch to ventilation while heating.'
  }
  return undefined
}

/** Whether the temperature sensor cannot be changed: Power and Ventilation read none (manual §4.3). */
export function sensorLocked(mode: OperatingMode | undefined): boolean {
  return mode === 'power' || mode === 'ventilation'
}

/** The sensor in use, or nothing in Power mode where no sensor is read. */
export function heaterSensor(heater: Heater): HeaterSensor | undefined {
  return heater.mode === 'heater_temperature' || heater.mode === 'external_temperature'
    ? heater.mode
    : undefined
}

/**
 * The sensor a temperature mode (Temperature or Thermostat) regulates on, for the readouts' check
 * mark: nothing in Power and Ventilation, which read no sensor (manual §4.3) even though the hub's
 * `mode` still carries one while ventilating.
 */
export function temperatureSource(heater: Heater): HeaterSensor | undefined {
  return sensorLocked(operatingMode(heater)) ? undefined : heaterSensor(heater)
}

/**
 * Whether the heater's external probe is fitted, as Settings › Heater offers it: the heater reports a
 * reading for it (no probe is the 0x7F sentinel, published as nothing), or it is already the sensor
 * in use (it stays available while the heater cannot say).
 */
export function externalProbeFitted(heater: Heater): boolean {
  return (
    heater.external_temperature_c !== undefined || heaterSensor(heater) === 'external_temperature'
  )
}

/**
 * A probe as the Temperature page lists it: a temperature Driver's record, or a heater's external
 * probe (`heater` set to the heater's id), there only while a heater Driver has published a heater
 * with one fitted (`heaterProbes`).
 */
export type TemperatureProbe = Partial<TemperatureSensor> & { heater?: string }

/** The probe id of a heater's external probe, apart from every temperature Driver's: `heater-cabin-external`. */
export function heaterProbeId(heaterId: string): string {
  return `heater-${heaterId}-external`
}

/**
 * Each heater's external probe as a temperature probe, heaters by id, only while it is fitted
 * (`externalProbeFitted`): the heater's Internal sensor sits in its air intake and is no cabin
 * reading. Named `Heater External`, with the heater's name after it when the van has more than one.
 * It has no `status` while its heater is not reporting (it reads Silent), `no_reading` while the
 * heater says nothing for it, else `ok`. The heater reports whole degrees, in Celsius.
 */
export function heaterProbes(
  heaters: Record<string, Heater>,
): { id: string; record: TemperatureProbe }[] {
  const ids = Object.keys(heaters).sort()
  return ids.flatMap((id) => {
    const heater = heaters[id]
    if (!externalProbeFitted(heater)) return []
    const celsius = heater.external_temperature_c
    const which = ids.length > 1 ? ` (${heater.name ?? id})` : ''
    const record: TemperatureProbe = { name: `Heater External${which}`, unit: 'C', heater: id }
    if (heater.driver !== undefined) record.driver = heater.driver
    if (isReporting(heater)) record.status = celsius === undefined ? 'no_reading' : 'ok'
    if (celsius !== undefined) record.temperature_c = celsius
    return [{ id: heaterProbeId(id), record }]
  })
}

/**
 * The reading the heater regulates on, for the dial: the external probe in External mode, else the
 * heater's own sensor (also in Power and Ventilation, where none is selected but it is still the
 * one reading every heater reports). `celsius` is undefined when the probe sends nothing (no probe
 * fitted: the 0x7F sentinel). The heater reports whole degrees.
 */
export function selectedProbe(heater: Heater): { label: string; celsius: number | undefined } {
  return heaterSensor(heater) === 'external_temperature'
    ? { label: 'External', celsius: heater.external_temperature_c }
    : { label: 'Internal', celsius: heater.internal_temperature_c }
}

/** The timer's quick choices as Venus OS offers them (minutes); 0 is Off. Manual §2.3: 30-720 min. */
export const TIMER_PRESETS = [30, 60, 90] as const

export function timerLabel(minutes: number): string {
  return minutes === 0 ? 'Off' : `${minutes} min`
}

/** Autoterm's two timers: `on` starts the heater after the time, `off` stops it after the time. */
export type HeaterTimerKind = 'on' | 'off'

/**
 * The page's timer, owned by whoever can act on it (today only the local dev heater: the hub has no
 * timer field). `minutes` is the armed time, 0 for none; `endsAt` is when the running countdown
 * fires, if one runs.
 */
export interface HeaterTimer {
  kind: HeaterTimerKind
  minutes: number
  endsAt: number | undefined
  onChange: (minutes: number) => void
  onKindChange: (kind: HeaterTimerKind) => void
}

export const SETPOINT_RANGE = { min: 1, max: 30 } as const
/** The levels the dial offers, as Venus does; the hub accepts 0-9 (ADR 0021) but 0 is not a level to run at. */
export const POWER_RANGE = { min: 1, max: 9 } as const

const MODE_DESCRIPTIONS: Record<OperatingMode, string> = {
  temperature: 'Maintains the target temperature by turning the flame down.',
  power: 'Runs at a fixed power level.',
  thermostat:
    'Heats to the target, then pauses the burner with the fan still blowing until it cools.',
  ventilation: 'Blows air without heating.',
}

/**
 * The fault in words: "Heater fault, error 30: No connection to the control panel", with the name
 * the Driver publishes (`error_name`) when it has one, else just the number.
 */
export function faultText(heater: Heater): string {
  const base = `Heater fault, error ${heater.error_code}`
  return heater.error_name ? `${base}: ${heater.error_name}` : base
}

/**
 * The line above Start/Stop, worded as Venus OS's heater page words it: what the selected mode does
 * while the heater is off, then live telemetry while it starts, runs and stops ("Heating to 15°C ·
 * room is 18°C"). Nothing when the heater is not reporting.
 */
export function statusLine(heater: Heater, mode: OperatingMode | undefined): string | undefined {
  if (!isReporting(heater)) return undefined
  if (hasError(heater)) return `${faultText(heater)}.`
  const degrees = (c: number | undefined) => (c === undefined ? '--' : `${Math.round(c)}°C`)
  const room = degrees(heater.internal_temperature_c)
  switch (heater.phase) {
    case 'starting':
      return 'Starting heater...'
    case 'warming_up':
      return 'Warming up...'
    case 'shutting_down':
      return 'Cooling down before stopping...'
    case 'standby':
      return `Paused at ${degrees(heater.setpoint_c)} · restarts when the room cools · room is ${room}`
    case 'running':
      if (mode === 'ventilation') return `Ventilating · room is ${room}`
      if (mode === 'power') {
        return `Running at power level ${heater.power_level ?? '--'} · room is ${room}`
      }
      return `Heating to ${degrees(heater.setpoint_c)} · room is ${room}`
    default:
      return mode === undefined ? undefined : MODE_DESCRIPTIONS[mode]
  }
}

/**
 * What Start will run, for its confirm dialog: the mode and the one setting it reads, as the heater
 * reported them (a start uses the reported settings, hub ADR 0021). "--" for a value not reported.
 */
export function startSummary(heater: Heater, mode: OperatingMode | undefined): string | undefined {
  const value = (v: number | undefined, unit = '') => (v === undefined ? '--' : `${v}${unit}`)
  const target = `target ${value(heater.setpoint_c, '°C')}`
  switch (mode) {
    case 'temperature':
      return `Temperature mode · ${target}`
    case 'thermostat':
      return `Thermostat mode · ${target} · burner pauses, fan keeps blowing`
    case 'power':
      return `Power mode · level ${value(heater.power_level)}`
    case 'ventilation':
      return `Ventilation · fan level ${value(heater.power_level)} · nothing burns`
    default:
      return undefined
  }
}

/** What the page calls the heater's state: the phase, else the raw code, else nothing. */
export function phaseLabel(heater: Heater): string | undefined {
  if (heater.ventilating === true) return 'Ventilating'
  if (heater.phase !== undefined) return PHASE_LABELS[heater.phase]
  return heater.status_code === undefined ? undefined : `Status ${heater.status_code}`
}

/**
 * Whether the heater is reporting at all. The Driver clears every live field after `stale_after_s`
 * without a valid status, so a heater with neither a phase nor a status code is unknown, not off.
 */
export function isReporting(heater: Heater): boolean {
  return heater.phase !== undefined || heater.status_code !== undefined
}

export function hasError(heater: Heater): boolean {
  return heater.error_code !== undefined && heater.error_code !== 0
}

/** A start is only accepted from `off` with no fault (hub ADR 0021). */
export function canStart(heater: Heater): boolean {
  return heater.phase === 'off' && heater.error_code === 0
}

/** Stop is always accepted, so it is offered whenever the heater is doing anything. */
export function canStop(heater: Heater): boolean {
  return heater.phase !== undefined && heater.phase !== 'off'
}

/** Settings writes are refused while shutting down and while ventilating. */
export function canChangeSettings(heater: Heater): boolean {
  return isReporting(heater) && heater.phase !== 'shutting_down' && heater.ventilating !== true
}

/** A running clock: `0:42`, `12:05`, or `1:02:05` from an hour up. */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds))
  const s = String(whole % 60).padStart(2, '0')
  const minutes = Math.floor(whole / 60)
  if (minutes < 60) return `${minutes}:${s}`
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${s}`
}
