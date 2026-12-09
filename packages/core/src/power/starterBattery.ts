import type { Battery, Charger } from '../types'

/** The van's starter battery as the bus reports it. */
export interface StarterBattery {
  voltage: number
  /** The publishing driver's alarm says `low`; the dashboard applies no threshold of its own. */
  low: boolean
  /** Which entity it was read off: a battery monitor's aux input, or an alternator charger's input. */
  source: 'battery' | 'charger'
  /** The device it was read off, when its Driver names it (an alternator charger, e.g. `Orion XS`). */
  name?: string
}

/** Where the reading comes from, in words: a card's second line, the same in both apps. */
export function starterSourceNote({ source, name }: StarterBattery): string {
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

/**
 * The starter battery: a battery monitor's aux input on it (SmartShunt `VS`, `starter_voltage_v`)
 * first, as it measures all the time, else an alternator (DC-DC) charger's input side
 * (`input_voltage_v`). Each comes with its own driver-decided alarm. First by sorted id, so the
 * reading never jumps between devices. `undefined` when nothing reports it.
 */
export function starterBattery(
  batteries: Record<string, Partial<Battery>>,
  chargers: Record<string, Partial<Charger>>,
): StarterBattery | undefined {
  const monitor = sorted(batteries).find((b) => b.starter_voltage_v !== undefined)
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
