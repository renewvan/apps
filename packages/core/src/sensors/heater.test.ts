import { describe, expect, it } from 'vite-plus/test'
import {
  canChangeSettings,
  canStart,
  canStop,
  externalProbeFitted,
  faultText,
  formatClock,
  heaterSensor,
  isReporting,
  modeSwitchBlock,
  OPERATING_MODES,
  operatingMode,
  phaseLabel,
  selectedProbe,
  sensorLocked,
  startSummary,
  statusLine,
  temperatureSource,
} from './heater'

describe('start summary', () => {
  const heater = { setpoint_c: 21, power_level: 4 } as const

  it('names the mode and the one setting the start reads', () => {
    expect(startSummary(heater, 'temperature')).toBe('Temperature mode · target 21°C')
    expect(startSummary(heater, 'thermostat')).toBe(
      'Thermostat mode · target 21°C · burner pauses, fan keeps blowing',
    )
    expect(startSummary(heater, 'power')).toBe('Power mode · level 4')
    expect(startSummary(heater, 'ventilation')).toBe('Ventilation · fan level 4 · nothing burns')
  })

  it('shows -- for a setting the heater has not reported, and nothing without a mode', () => {
    expect(startSummary({}, 'temperature')).toBe('Temperature mode · target --')
    expect(startSummary({}, 'power')).toBe('Power mode · level --')
    expect(startSummary(heater, undefined)).toBeUndefined()
  })
})

describe('operating mode', () => {
  it('reads fixed power as Power and either sensor as Temperature', () => {
    expect(operatingMode({ mode: 'power' })).toBe('power')
    expect(operatingMode({ mode: 'heater_temperature' })).toBe('temperature')
    expect(operatingMode({ mode: 'external_temperature' })).toBe('temperature')
    expect(operatingMode({ mode: 'heater_temperature', thermostat: false })).toBe('temperature')
    expect(operatingMode({ mode: 'heater_temperature', thermostat: true })).toBe('thermostat')
    // Thermostat means nothing in Power mode.
    expect(operatingMode({ mode: 'power', thermostat: true })).toBe('power')
    expect(operatingMode({})).toBeUndefined()
  })

  it('reads a fan-only heater as Ventilation whatever its stored mode is', () => {
    expect(operatingMode({ mode: 'power', ventilating: true })).toBe('ventilation')
  })

  it('names the sensor only in a temperature mode', () => {
    expect(heaterSensor({ mode: 'external_temperature' })).toBe('external_temperature')
    expect(heaterSensor({ mode: 'power' })).toBeUndefined()
    expect(heaterSensor({})).toBeUndefined()
  })

  it('reads the external probe as fitted while it reports, or while it is the sensor in use', () => {
    expect(externalProbeFitted({ external_temperature_c: 4 })).toBe(true)
    expect(externalProbeFitted({ mode: 'external_temperature' })).toBe(true)
    expect(externalProbeFitted({ mode: 'heater_temperature', internal_temperature_c: 18 })).toBe(
      false,
    )
  })

  it('names the temperature source only in Temperature and Thermostat', () => {
    expect(temperatureSource({ mode: 'heater_temperature' })).toBe('heater_temperature')
    expect(temperatureSource({ mode: 'external_temperature', thermostat: true })).toBe(
      'external_temperature',
    )
    expect(temperatureSource({ mode: 'power' })).toBeUndefined()
    expect(temperatureSource({ mode: 'external_temperature', ventilating: true })).toBeUndefined()
    expect(temperatureSource({})).toBeUndefined()
  })

  it('offers the four modes the heater can be commanded into, not Heat + ventilation', () => {
    expect(OPERATING_MODES.map((m) => m.key)).toEqual([
      'power',
      'temperature',
      'thermostat',
      'ventilation',
    ])
  })
})

describe('mode switch rules', () => {
  const running = { phase: 'running' } as const
  const off = { phase: 'off' } as const

  it('refuses Ventilation from a heating mode, and a heating mode from Ventilation, while on', () => {
    expect(modeSwitchBlock(running, 'temperature', 'ventilation')).toBeDefined()
    expect(modeSwitchBlock(running, 'thermostat', 'ventilation')).toBeDefined()
    expect(modeSwitchBlock(running, 'ventilation', 'temperature')).toBeDefined()
    expect(modeSwitchBlock(running, 'ventilation', 'power')).toBeDefined()
  })

  it('allows switching between heating modes while on', () => {
    expect(modeSwitchBlock(running, 'temperature', 'power')).toBeUndefined()
    expect(modeSwitchBlock(running, 'power', 'thermostat')).toBeUndefined()
  })

  it('allows every switch with the heater off, and a re-select', () => {
    expect(modeSwitchBlock(off, 'ventilation', 'temperature')).toBeUndefined()
    expect(modeSwitchBlock(off, 'temperature', 'ventilation')).toBeUndefined()
    expect(modeSwitchBlock(running, 'ventilation', 'ventilation')).toBeUndefined()
  })

  it('locks the sensor in the modes that read none', () => {
    expect(sensorLocked('power')).toBe(true)
    expect(sensorLocked('thermostat')).toBe(false)
    expect(sensorLocked('ventilation')).toBe(true)
    expect(sensorLocked('temperature')).toBe(false)
  })
})

describe('status line', () => {
  it('describes the selected mode while the heater is off', () => {
    expect(statusLine({ phase: 'off', error_code: 0 }, 'temperature')).toBe(
      'Maintains the target temperature by turning the flame down.',
    )
    expect(statusLine({ phase: 'off', error_code: 0 }, 'power')).toBe(
      'Runs at a fixed power level.',
    )
  })

  it('reads the transitions', () => {
    expect(statusLine({ phase: 'starting' }, 'power')).toBe('Starting heater...')
    expect(
      statusLine({ phase: 'standby', setpoint_c: 18, internal_temperature_c: 20 }, 'thermostat'),
    ).toBe('Paused at 18°C · restarts when the room cools · room is 20°C')
    expect(statusLine({ phase: 'warming_up' }, 'power')).toBe('Warming up...')
    expect(statusLine({ phase: 'shutting_down' }, 'power')).toBe('Cooling down before stopping...')
  })

  it('shows the target and the room while running, as Venus does', () => {
    const running = {
      phase: 'running',
      setpoint_c: 15,
      power_level: 4,
      internal_temperature_c: 47.6,
    } as const
    expect(statusLine(running, 'temperature')).toBe('Heating to 15°C · room is 48°C')
    expect(statusLine(running, 'power')).toBe('Running at power level 4 · room is 48°C')
    expect(statusLine(running, 'ventilation')).toBe('Ventilating · room is 48°C')
    expect(statusLine({ phase: 'running' }, 'temperature')).toBe('Heating to -- · room is --')
  })

  it('names a fault, and says nothing when the heater is not reporting', () => {
    expect(statusLine({ phase: 'off', error_code: 30 }, 'power')).toBe('Heater fault, error 30.')
    expect(statusLine({}, 'power')).toBeUndefined()
  })
})

describe('heater helpers', () => {
  it('starts only from off with error 0', () => {
    expect(canStart({ phase: 'off', error_code: 0 })).toBe(true)
    expect(canStart({ phase: 'off', error_code: 30 })).toBe(false)
    expect(canStart({ phase: 'off' })).toBe(false)
    expect(canStart({ phase: 'running', error_code: 0 })).toBe(false)
  })

  it('stops from any phase but off, or unknown', () => {
    expect(canStop({ phase: 'running' })).toBe(true)
    expect(canStop({ phase: 'starting' })).toBe(true)
    expect(canStop({ phase: 'off' })).toBe(false)
    expect(canStop({})).toBe(false)
  })

  it('refuses settings while shutting down, ventilating or silent', () => {
    expect(canChangeSettings({ phase: 'running' })).toBe(true)
    expect(canChangeSettings({ phase: 'shutting_down' })).toBe(false)
    expect(canChangeSettings({ phase: 'off', ventilating: true })).toBe(false)
    expect(canChangeSettings({})).toBe(false)
  })

  it('treats a heater with no phase and no code as not reporting', () => {
    expect(isReporting({})).toBe(false)
    expect(isReporting({ status_code: '9.9' })).toBe(true)
    expect(phaseLabel({ status_code: '9.9' })).toBe('Status 9.9')
    expect(phaseLabel({ phase: 'warming_up' })).toBe('Warming up')
    expect(phaseLabel({ phase: 'running', ventilating: true })).toBe('Ventilating')
    expect(phaseLabel({})).toBeUndefined()
  })

  it('formats the running clock', () => {
    expect(formatClock(0)).toBe('0:00')
    expect(formatClock(42)).toBe('0:42')
    expect(formatClock(725)).toBe('12:05')
    expect(formatClock(3725)).toBe('1:02:05')
    expect(formatClock(-3)).toBe('0:00')
  })
})

describe('selected probe', () => {
  const base = { internal_temperature_c: 8, external_temperature_c: 3 }
  it('is the external probe in External mode', () => {
    expect(selectedProbe({ ...base, mode: 'external_temperature' })).toEqual({
      label: 'External',
      celsius: 3,
    })
  })
  it("is the heater's own sensor in every other mode", () => {
    for (const mode of ['heater_temperature', 'power', undefined] as const) {
      expect(selectedProbe({ ...base, mode })).toEqual({ label: 'Internal', celsius: 8 })
    }
  })
  it('has no reading when the probe sends nothing', () => {
    expect(selectedProbe({ mode: 'external_temperature' }).celsius).toBeUndefined()
  })
})

describe('fault text', () => {
  it('names the fault when the Driver publishes a name', () => {
    expect(faultText({ error_code: 30, error_name: 'No connection to the control panel' })).toBe(
      'Heater fault, error 30: No connection to the control panel',
    )
  })
  it('falls back to the number', () => {
    expect(faultText({ error_code: 99 })).toBe('Heater fault, error 99')
  })
  it('is the status line while a named fault shows', () => {
    expect(
      statusLine(
        { phase: 'off', error_code: 13, error_name: 'No ignition after two start attempts' },
        'power',
      ),
    ).toBe('Heater fault, error 13: No ignition after two start attempts.')
  })
})
