import { describe, expect, it } from 'vite-plus/test'
import type { Battery, Charger, Solar } from '../types'
import {
  buildFlow,
  flowFromBus,
  IDLE_W,
  inputWatts,
  pulseClock,
  pulsePass,
  shownSources,
  withNotReportingSources,
  withoutStarter,
  type FlowEdge,
  type NodeId,
} from './flowModel'

const battery = (soc: number, powerW: number): Battery => ({
  soc_pct: soc,
  voltage_v: 13.2,
  current_a: Math.round((powerW / 13.2) * 10) / 10,
  power_w: powerW,
})

const solar = (powerW: number): Solar => ({ power_w: powerW, battery_voltage_v: 13.4 })

const charger = (source: 'alternator' | 'ac', powerW: number): Charger => ({
  voltage_v: 13.8,
  power_w: powerW,
  source,
})

const edge = (edges: FlowEdge[], from: NodeId, to: NodeId): number =>
  edges.find((e) => e.from === from && e.to === to)?.watts ?? NaN

describe('buildFlow without an inverter', () => {
  it('derives the loads as everything in minus what the battery absorbed', () => {
    const flow = buildFlow({
      battery: battery(83, 950),
      solar: solar(1850),
      alternator: undefined,
      shore: undefined,
    })

    expect(flow.nodes.loads.watts).toBe(900)
    expect(edge(flow.edges, 'battery', 'loads')).toBe(900)
  })

  it('reads a discharging battery as loads drawn from it, not as negative input', () => {
    const flow = buildFlow({
      battery: battery(61, -185),
      solar: solar(0),
      alternator: undefined,
      shore: undefined,
    })

    expect(flow.batteryState).toBe('discharging')
    expect(flow.nodes.loads.watts).toBe(185)
  })

  it('never reports negative loads when the battery absorbs more than the sources supply', () => {
    // A shunt and a charger sampled a moment apart can disagree; loads must clamp at zero.
    const flow = buildFlow({
      battery: battery(50, 500),
      solar: solar(100),
      alternator: undefined,
      shore: undefined,
    })

    expect(flow.nodes.loads.watts).toBe(0)
  })

  it('treats shunt jitter around zero as idle, not as charging or discharging', () => {
    const calm = (w: number) =>
      buildFlow({
        battery: battery(100, w),
        solar: undefined,
        alternator: undefined,
        shore: undefined,
      }).batteryState

    expect(calm(IDLE_W)).toBe('idle')
    expect(calm(-IDLE_W)).toBe('idle')
    expect(calm(IDLE_W + 1)).toBe('charging')
    expect(calm(-IDLE_W - 1)).toBe('discharging')
  })

  it('picks the first complete charger of each source, skipping partial ones', () => {
    const flow = flowFromBus(
      { house: battery(80, 0) },
      {},
      {
        partial: { source: 'alternator', power_w: 999 },
        alt: charger('alternator', 300),
        shore: charger('ac', 450),
      },
    )

    expect(flow.nodes.alternator).toMatchObject({ present: true, watts: 300 })
    expect(flow.nodes.shore).toMatchObject({ present: true, watts: 450 })
  })

  it('draws no alternator while its only charger is still partial', () => {
    const flow = flowFromBus(
      { house: battery(80, 0) },
      {},
      { partial: { source: 'alternator', power_w: 999 } },
    )

    expect(flow.nodes.alternator.present).toBe(false)
  })

  it('reads the battery the selection names, and Auto by sorted id whatever the arrival order', () => {
    const one = battery(80, 0)
    const two = battery(40, 0)

    expect(flowFromBus({ b: two, a: one }, {}, {}).soc).toBe(80)
    expect(flowFromBus({ a: one, b: two }, {}, {}).soc).toBe(80)
    expect(flowFromBus({ a: one, b: two }, {}, {}, 'b').soc).toBe(40)
    expect(flowFromBus({ a: one, b: two }, {}, {}, 'gone').soc).toBe(80)
  })

  it('marks nothing present until the battery has published its core measurements', () => {
    const flow = flowFromBus({ house: { soc_pct: 80 } }, {}, {})

    expect(flow.nodes.battery.present).toBe(false)
    expect(flow.nodes.loads.present).toBe(false)
  })
})

describe('buildFlow during an Orion XS emergency charge', () => {
  // Captured on the van: the Orion charges the starter battery from the house battery.
  const reversed: Charger = {
    voltage_v: 12.93,
    current_a: -18.4,
    power_w: -238,
    input_voltage_v: 14.41,
    source: 'alternator',
    charge_state: 'emergency_charge',
  }

  it('says the alternator charger is charging the starter battery, with its signed watts', () => {
    const flow = buildFlow({
      battery: battery(93, -343),
      solar: solar(0),
      alternator: reversed,
      shore: undefined,
    })

    expect(flow.nodes.alternator.watts).toBe(-238)
    expect(flow.nodes.alternator.sub).toBe('Charging starter battery')
  })

  it('draws no flow into the house battery and keeps every edge non-negative', () => {
    const flow = buildFlow({
      battery: battery(93, -343),
      solar: solar(0),
      alternator: reversed,
      shore: undefined,
    })

    expect(edge(flow.edges, 'alternator', 'battery')).toBe(0)
    expect(flow.edges.every((e) => e.watts >= 0)).toBe(true)
    expect(inputWatts(flow)).toBe(0)
  })

  it('leaves the starter battery out of the loads: they are the battery draw less its share', () => {
    const flow = buildFlow({
      battery: battery(93, -343),
      solar: solar(0),
      alternator: reversed,
      shore: undefined,
    })

    expect(flow.nodes.loads.watts).toBe(105)
  })

  it('has no subtitle while the alternator charges forwards', () => {
    const flow = buildFlow({
      battery: battery(80, 200),
      solar: solar(0),
      alternator: charger('alternator', 250),
      shore: undefined,
    })

    expect(flow.nodes.alternator.sub).toBeUndefined()
  })
})

describe('buildFlow with an inverter', () => {
  it('splits the load: AC through the inverter, DC straight off the battery, and the battery balances', () => {
    // solar 1850 - inverted AC 900 - DC 250 = +700 W into the battery.
    const flow = buildFlow({
      battery: battery(81, 700),
      solar: solar(1850),
      alternator: undefined,
      shore: undefined,
      inverter: { state: 'inverting', acOutW: 900 },
      dcLoadsW: 250,
    })

    expect(flow.nodes.loads.present).toBe(false)
    expect(flow.nodes.acLoads.watts).toBe(900)
    expect(flow.nodes.dcLoads.watts).toBe(250)
    expect(edge(flow.edges, 'battery', 'inverter')).toBe(900)
    expect(edge(flow.edges, 'inverter', 'battery')).toBe(0)
  })

  it('serves the AC loads from shore first and charges the battery with what is left', () => {
    // Shore 1500 W, AC loads 400 W: 1100 W is left for the charger.
    const flow = buildFlow({
      battery: battery(64, 1310),
      solar: solar(300),
      alternator: undefined,
      shore: charger('ac', 1500),
      inverter: { state: 'charging', acOutW: 400 },
      dcLoadsW: 90,
    })

    expect(edge(flow.edges, 'shore', 'inverter')).toBe(1500)
    expect(edge(flow.edges, 'inverter', 'battery')).toBe(1100)
    expect(edge(flow.edges, 'battery', 'inverter')).toBe(0)
  })

  it('inverts only the part of the AC load that shore cannot cover', () => {
    const flow = buildFlow({
      battery: battery(70, -500),
      solar: undefined,
      alternator: undefined,
      shore: charger('ac', 300),
      inverter: { state: 'inverting', acOutW: 800 },
      dcLoadsW: 0,
    })

    expect(edge(flow.edges, 'battery', 'inverter')).toBe(500)
    expect(edge(flow.edges, 'inverter', 'battery')).toBe(0)
  })

  it('falls back to the single derived Loads node when the inverter has not published', () => {
    const flow = buildFlow({
      battery: battery(83, 950),
      solar: solar(1850),
      alternator: undefined,
      shore: undefined,
      inverter: undefined,
      dcLoadsW: 250,
    })

    expect(flow.nodes.loads.present).toBe(true)
    expect(flow.nodes.acLoads.present).toBe(false)
    expect(flow.nodes.dcLoads.present).toBe(false)
  })
})

describe('the charging pulse clock', () => {
  it('puts two bands with the same pass on the same beat, whenever each was mounted', () => {
    const now = 1_700_000_123_456
    const a = pulseClock(2.4, now)
    const b = pulseClock(2.4, now)

    expect(a).toEqual(b)
  })

  it('starts a loop part-way through, at the beat the wall clock is on', () => {
    // A 2 s pass and the 2 s rest make a 4 s period: a whole number of milliseconds, so exact.
    const atMs = (secondsIntoLoop: number) => 4_000 * 1_000_000 + secondsIntoLoop * 1000

    expect(pulseClock(2, atMs(0)).delayS).toBeCloseTo(0)
    // A second and a half into the loop, it starts there: a negative delay of that much.
    expect(pulseClock(2, atMs(1.5)).delayS).toBeCloseTo(-1.5)
    expect(pulseClock(2, atMs(1.5)).passS).toBe(2)
  })

  it('rounds the pass to a tenth of a second, so a wobbling reading does not restart the loop', () => {
    const peakW = 1000
    expect(pulsePass(400, peakW)).toBe(pulsePass(402, peakW))
    expect(pulsePass(0, peakW)).toBe(3.2)
    expect(pulsePass(peakW, peakW)).toBe(1.6)
  })

  it('counts what solar, the alternator and shore power feed in, and not what leaves the battery', () => {
    const flow = flowFromBus({ house: battery(80, -50) }, { roof: solar(300) }, {})

    // 300 W of solar in; the 350 W the loads draw is not input.
    expect(flow.edges.find((e) => e.to === 'loads')?.watts).toBe(350)
    expect(inputWatts(flow)).toBe(300)
  })
})

describe('flowFromBus device keys', () => {
  const house = battery(80, 100)

  it('keys each source by the instance its node reads', () => {
    const flow = flowFromBus(
      { house },
      { partial: { power_w: 5 }, roof: solar(300) },
      { dcdc: charger('alternator', 200), mains: charger('ac', 400) },
    )

    expect(flow.nodes.battery.instance).toBe('battery:house')
    expect(flow.nodes.solar.instance).toBe('solar:roof')
    expect(flow.nodes.alternator.instance).toBe('charger:dcdc')
    expect(flow.nodes.shore.instance).toBe('charger:mains')
    expect(flow.nodes.loads.instance).toBeUndefined()
  })

  it('has no key for a source that is not on the bus', () => {
    const flow = flowFromBus({ house }, {}, {})

    expect(flow.nodes.solar.instance).toBeUndefined()
    expect(flow.nodes.shore.instance).toBeUndefined()
  })
})

describe('sources that are not reporting', () => {
  const flow = flowFromBus({ house: battery(80, 100) }, { roof: solar(300) }, {})
  const off = { state: 'silent', text: 'Off', instance: 'charger:bluesmart' } as const

  it('marks a source that is not present, keeping every number and edge', () => {
    const next = withNotReportingSources(flow, { shore: off })
    expect(next.nodes.shore).toMatchObject({
      present: false,
      watts: undefined,
      instance: 'charger:bluesmart',
      notReporting: { state: 'silent', text: 'Off' },
    })
    expect(next.edges).toEqual(flow.edges)
    expect(next.peakW).toBe(flow.peakW)
  })

  it('leaves a reporting source as it is', () => {
    const next = withNotReportingSources(flow, { solar: { ...off, instance: 'solar:old' } })
    expect(next.nodes.solar).toEqual(flow.nodes.solar)
  })

  it('lists the sources a layout draws, reporting or not, in source order', () => {
    expect(shownSources(flow)).toEqual(['solar'])
    expect(shownSources(withNotReportingSources(flow, { shore: off }))).toEqual(['solar', 'shore'])
  })
})

describe('the starter battery on the alternator source', () => {
  const orion: Charger = { voltage_v: 13.0, power_w: 0, source: 'alternator', charge_state: 'off' }

  it('shows its voltage under the alternator', () => {
    const flow = buildFlow({
      battery: battery(80, -50),
      solar: undefined,
      alternator: orion,
      shore: undefined,
      starter: { voltage: 12.61, low: false, source: 'charger' },
    })

    expect(flow.nodes.alternator.sub).toBe('Starter 12.61 V')
  })

  it('says it is low when the driver raised the alarm', () => {
    const flow = buildFlow({
      battery: battery(80, -50),
      solar: undefined,
      alternator: orion,
      shore: undefined,
      starter: { voltage: 12.31, low: true, source: 'charger' },
    })

    expect(flow.nodes.alternator.sub).toBe('Starter low · 12.31 V')
  })

  it('adds the voltage to an emergency charge', () => {
    const flow = buildFlow({
      battery: battery(93, -343),
      solar: undefined,
      alternator: { ...orion, power_w: -238, charge_state: 'emergency_charge' },
      shore: undefined,
      starter: { voltage: 14.21, low: false, source: 'charger' },
    })

    expect(flow.nodes.alternator.sub).toBe('Charging starter · 14.21 V')
  })

  it('reads it off the bus: the shunt aux input first, else the alternator charger input', () => {
    const house = {
      ...battery(80, -50),
      starter_voltage_v: 12.55,
      starter_voltage_alarm: 'ok' as const,
    }
    const alternator = { ...orion, input_voltage_v: 12.4, input_voltage_alarm: 'low' as const }

    expect(flowFromBus({ house }, {}, { alternator }).nodes.alternator.sub).toBe('Starter 12.55 V')
    expect(flowFromBus({ house: battery(80, -50) }, {}, { alternator }).nodes.alternator.sub).toBe(
      'Starter low · 12.40 V',
    )
  })
})

describe('withoutStarter', () => {
  const orion: Charger = {
    voltage_v: 13.0,
    power_w: -238,
    source: 'alternator',
    charge_state: 'emergency_charge',
  }
  const flow = buildFlow({
    battery: battery(93, -343),
    solar: undefined,
    alternator: orion,
    shore: undefined,
    starter: { voltage: 14.21, low: false, source: 'charger' },
  })

  it('drops the starter and the alternator line that says it, and nothing else', () => {
    const without = withoutStarter(flow)
    expect(flow.nodes.alternator.sub).toBeDefined()
    expect(without.starter).toBeUndefined()
    expect(without.nodes.alternator.sub).toBeUndefined()
    expect(without.nodes.alternator.watts).toBe(flow.nodes.alternator.watts)
    expect(without.edges).toBe(flow.edges)
  })

  it('returns the same snapshot when there is no starter to drop', () => {
    const bare = withoutStarter(flow)
    expect(withoutStarter(bare)).toBe(bare)
  })
})
