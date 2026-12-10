import { describe, expect, it } from 'vite-plus/test'
import type { Battery, Charger } from '../types'
import { starterBattery, starterGauge, starterSourceNote } from './starterBattery'

const house: Battery = { soc_pct: 93, voltage_v: 12.95, current_a: -26.4, power_w: -342 }
const orion: Charger = {
  voltage_v: 12.94,
  input_voltage_v: 12.31,
  input_voltage_alarm: 'low',
  source: 'alternator',
}

describe('starterBattery', () => {
  it('reads the starter battery off the alternator charger input', () => {
    expect(starterBattery({ shunt: house }, { orion })).toEqual({
      voltage: 12.31,
      low: true,
      source: 'charger',
    })
  })

  it("prefers a battery monitor's aux input on the starter battery over the charger", () => {
    const shunt = { ...house, starter_voltage_v: 12.62, starter_voltage_alarm: 'ok' as const }

    expect(starterBattery({ shunt }, { orion })).toEqual({
      voltage: 12.62,
      low: false,
      source: 'battery',
    })
  })

  it('ignores an AC charger: its input is mains, not the starter battery', () => {
    const mains: Charger = { voltage_v: 13.3, input_voltage_v: 230, source: 'ac' }

    expect(starterBattery({}, { mains })).toBeUndefined()
  })

  it('is not low while the driver has published no alarm', () => {
    const quiet: Charger = { ...orion, input_voltage_alarm: undefined }

    expect(starterBattery({}, { orion: quiet })?.low).toBe(false)
  })

  it('is undefined when nothing reports the starter battery', () => {
    expect(starterBattery({ shunt: house }, {})).toBeUndefined()
  })

  it('takes the first source by sorted id, so the reading does not jump between devices', () => {
    const a = { ...house, starter_voltage_v: 12.5 }
    const b = { ...house, starter_voltage_v: 12.7 }

    expect(starterBattery({ b, a }, {})?.voltage).toBe(12.5)
  })
})

describe('starterBattery: a starter battery instance (hub ADR 0037)', () => {
  const input: Partial<Battery> = {
    kind: 'starter',
    name: 'Orion XS input',
    voltage_v: 12.6,
    voltage_alarm: 'low',
  }
  const aux: Partial<Battery> = { kind: 'starter', name: 'SmartShunt aux', voltage_v: 12.4 }

  it('wins over what an older Driver reports on another instance', () => {
    const shunt = { ...house, starter_voltage_v: 12.62 }

    expect(starterBattery({ shunt, 'hq-input': input }, { orion })).toEqual({
      voltage: 12.6,
      low: true,
      source: 'instance',
      name: 'Orion XS input',
      id: 'hq-input',
      mode: 'auto',
    })
  })

  it('takes the chosen one, else the first by sorted id', () => {
    const batteries = { 'if02-aux': aux, 'hq-input': input }

    expect(starterBattery(batteries, {})?.id).toBe('hq-input')
    expect(starterBattery(batteries, {}, 'if02-aux')).toMatchObject({
      id: 'if02-aux',
      mode: 'selected',
    })
    expect(starterBattery(batteries, {}, 'gone')).toMatchObject({
      id: 'hq-input',
      mode: 'fallback',
    })
  })

  it('never picks a leisure battery, even when it is chosen', () => {
    expect(starterBattery({ shunt: house, 'hq-input': input }, {}, 'shunt')?.id).toBe('hq-input')
  })

  it('waits for a voltage, and falls back to the older reports meanwhile', () => {
    const silent = { kind: 'starter' as const, name: 'Orion XS input' }

    expect(starterBattery({ 'hq-input': silent }, { orion })?.source).toBe('charger')
  })

  it('says where it is read', () => {
    expect(starterSourceNote(starterBattery({ 'hq-input': input }, {})!)).toBe(
      'Read at the Orion XS input',
    )
  })
})

describe('starterGauge', () => {
  it('reads 0 at 11 V and below, 1 at 14.4 V and above, and between linearly', () => {
    expect(starterGauge(10)).toBe(0)
    expect(starterGauge(11)).toBe(0)
    expect(starterGauge(12.7)).toBeCloseTo(0.5)
    expect(starterGauge(14.4)).toBe(1)
    expect(starterGauge(15)).toBe(1)
  })
})
