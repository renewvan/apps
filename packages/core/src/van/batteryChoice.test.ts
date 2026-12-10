import { describe, expect, it } from 'vite-plus/test'
import { emptyRenewvanBusState, type Battery, type Charger, type RenewvanBusState } from '../types'
import { batteryChoiceInstances, batteryChoiceOptions } from './batteryChoice'
import { liveVan, type LiveVanInput } from './liveVan'

const leisure = (name?: string): Battery => ({
  name,
  soc_pct: 80,
  voltage_v: 13.2,
  current_a: 1,
  power_w: 13,
})
const starter = (name: string) => ({ kind: 'starter', name, voltage_v: 12.6 }) as Battery

function van(state: Partial<RenewvanBusState>, rest: Partial<LiveVanInput> = {}) {
  return liveVan({
    state: { ...emptyRenewvanBusState, ...state },
    primaryBattery: null,
    relayGroups: {},
    relayGroupList: null,
    relayOrder: [],
    vanDetails: null,
    winterMode: null,
    demoMode: false,
    status: 'connected',
    settled: true,
    ...rest,
  })
}

const batteries = {
  '512': leisure(),
  bank: leisure('Bank'),
  'hq-input': starter('Orion XS input'),
  'if02-aux': starter('SmartShunt aux'),
}

describe('batteryChoiceInstances', () => {
  it('offers the leisure instances for the Primary battery, the starter ones for the Starter battery', () => {
    const v = van({ batteries })
    expect(batteryChoiceInstances(v, 'primary').map((b) => b.id)).toEqual(['512', 'bank'])
    expect(batteryChoiceInstances(v, 'starter').map((b) => b.id)).toEqual(['hq-input', 'if02-aux'])
  })
})

describe('batteryChoiceOptions', () => {
  it('lists Auto, then each instance labelled like its card, and names the one read', () => {
    expect(batteryChoiceOptions(van({ batteries }), 'primary')).toEqual({
      selection: 'auto',
      options: [
        { value: 'auto', label: 'Auto' },
        { value: '512', label: '512' },
        { value: 'bank', label: 'Bank' },
      ],
      choosable: true,
      current: '512',
      note: 'Reading from 512',
    })
  })

  it('says so when the chosen one is not there', () => {
    const options = batteryChoiceOptions(van({ batteries }, { starterBattery: 'gone' }), 'starter')
    expect(options.current).toBe('Orion XS input')
    expect(options.note).toBe('gone is not available, using Orion XS input')
  })

  it('stays choosable while the chosen instance is silent, so the choice can be undone', () => {
    const silent = { ...batteries, bank: { name: 'Bank', soc_pct: 61 } as Battery }
    const options = batteryChoiceOptions(
      van({ batteries: silent }, { primaryBattery: 'bank' }),
      'primary',
    )
    expect(options.choosable).toBe(true)
    expect(options.options.find((option) => option.value === 'bank')?.description).toBe(
      'Not reporting',
    )
    expect(options.note).toBe('bank is not available, using 512')
  })

  it('is choosable with a single instance, so the choice is always findable', () => {
    const options = batteryChoiceOptions(van({ batteries: { '512': leisure() } }), 'primary')
    expect(options.choosable).toBe(true)
    expect(options.options.map((option) => option.value)).toEqual(['auto', '512'])
  })

  it('has nothing to choose with only an older Driver reading, and names it', () => {
    const orion = { voltage_v: 13, input_voltage_v: 12.4, source: 'alternator', name: 'Orion XS' }
    const options = batteryChoiceOptions(
      van({ batteries: { '512': leisure() }, chargers: { orion: orion as Charger } }),
      'starter',
    )
    expect(options.choosable).toBe(false)
    expect(options.current).toBeUndefined()
    expect(options.note).toBe('Read at the Orion XS input')
  })
})
