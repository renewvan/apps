import { isStarterBattery, type Battery, type Charger, type StarterAlarm } from '../types'
import { AUTO_PRIMARY_BATTERY, compareInstanceIds, type PrimaryBatteryMode } from './primaryBattery'

/** The Starter battery choice that lets the clients pick: the first starter instance by id. */
export const AUTO_STARTER_BATTERY = AUTO_PRIMARY_BATTERY

/** The van's starter battery as the bus reports it. */
export interface StarterBattery {
  voltage: number
  /** The publishing driver's alarm says `low`; the dashboard applies no threshold of its own. */
  low: boolean
  /**
   * Where it was read: a starter battery instance of its own (`instance`, hub ADR 0037), or, from a
   * Driver that predates it, a battery monitor's aux input or an alternator charger's input.
   */
  source: 'instance' | 'battery' | 'charger'
  /** The instance or device it was read off, when its Driver names it (e.g. `Orion XS input`). */
  name?: string
  /** The starter battery instance (`source` `instance`), and how it was picked, as the Primary battery's. */
  id?: string
  mode?: PrimaryBatteryMode
}

/** A starter battery's alarm in words, as its card's chip says it. */
export const STARTER_ALARM_LABELS: Record<StarterAlarm, string> = { ok: 'OK', low: 'Low' }

/** Where the reading comes from, in words: a card's second line, the same in both apps. */
export function starterSourceNote({ source, name, id }: StarterBattery): string {
  if (source === 'instance') return `Read at the ${name ?? id}`
  if (source === 'battery') return 'Read by the battery monitor'
  return `Read at the ${name ?? 'alternator charger'} input`
}

/**
 * How full a gauge for the starter battery reads, 0 to 1: a rough 11 V (flat) to 14.4 V (the
 * alternator charging it) scale, for drawing only. Whether it is low is the driver's alarm, not this.
 */
export function starterGauge(voltage: number): number {
  return Math.max(0, Math.min(1, (voltage - 11) / 3.4))
}

const sorted = <T>(records: Record<string, T>): T[] =>
  Object.keys(records)
    .sort()
    .map((id) => records[id])

/** Ids of the starter battery instances that report a voltage, in the order Auto prefers them. */
export function starterBatteryIds(batteries: Record<string, Partial<Battery>>): string[] {
  return Object.keys(batteries)
    .filter((id) => isStarterBattery(batteries[id]) && batteries[id].voltage_v !== undefined)
    .sort(compareInstanceIds)
}

/**
 * The starter battery. A starter battery instance first (hub ADR 0037): the chosen one while it
 * reports, else the first by sorted id (`mode` as the Primary battery's). While none is on the bus,
 * what a Driver that predates them reports: a battery monitor's aux input on it (SmartShunt `VS`,
 * `starter_voltage_v`), as it measures all the time, else an alternator (DC-DC) charger's input
 * side (`input_voltage_v`). Each comes with its own driver-decided alarm. First by sorted id, so
 * the reading never jumps between devices. `undefined` when nothing reports it.
 */
export function starterBattery(
  batteries: Record<string, Partial<Battery>>,
  chargers: Record<string, Partial<Charger>>,
  selection: string = AUTO_STARTER_BATTERY,
): StarterBattery | undefined {
  const ids = starterBatteryIds(batteries)
  if (ids.length > 0) {
    const chosen = selection !== AUTO_STARTER_BATTERY && ids.includes(selection)
    const id = chosen ? selection : ids[0]
    const starter = batteries[id]
    return {
      voltage: starter.voltage_v!,
      low: starter.voltage_alarm === 'low',
      source: 'instance',
      name: starter.name,
      id,
      mode: chosen ? 'selected' : selection === AUTO_STARTER_BATTERY ? 'auto' : 'fallback',
    }
  }
  const monitor = sorted(batteries).find(
    (b) => !isStarterBattery(b) && b.starter_voltage_v !== undefined,
  )
  if (monitor) {
    return {
      voltage: monitor.starter_voltage_v!,
      low: monitor.starter_voltage_alarm === 'low',
      source: 'battery',
    }
  }
  const charger = sorted(chargers).find(
    (c) => c.source === 'alternator' && c.input_voltage_v !== undefined,
  )
  if (charger) {
    return {
      voltage: charger.input_voltage_v!,
      low: charger.input_voltage_alarm === 'low',
      source: 'charger',
      name: charger.name,
    }
  }
  return undefined
}
