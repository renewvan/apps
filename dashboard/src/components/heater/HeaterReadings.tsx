import { Check } from 'lucide-react'
import { temperatureSource } from '@renewvan/core/sensors'
import type { Heater } from '@/types'

function fmt(value: number | undefined, digits: number, unit: string): string {
  return value === undefined ? '—' : `${value.toFixed(digits)} ${unit}`
}

function Readout({ label, value, source }: { label: string; value: string; source?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-muted flex items-center gap-1 text-xs">
        {label}
        {source && (
          <Check
            className="text-accent size-3.5"
            strokeWidth={3}
            role="img"
            aria-label="temperature source"
          />
        )}
      </dt>
      <dd className="truncate text-sm font-semibold tabular-nums">{value}</dd>
    </div>
  )
}

/**
 * The heater's sensor readings, as the children of a two-column `<dl>`. External is the probe; "—"
 * when none is fitted (the 0x7F sentinel). The heater's own internal sensor is a different reading,
 * shown separately. A check marks the sensor a Temperature or Thermostat mode regulates on.
 */
export function HeaterReadings({ heater, reporting }: { heater: Heater; reporting: boolean }) {
  const source = reporting ? temperatureSource(heater) : undefined
  return (
    <>
      <Readout
        label="External"
        value={reporting ? fmt(heater.external_temperature_c, 1, '°C') : '—'}
        source={source === 'external_temperature'}
      />
      <Readout
        label="Internal"
        value={reporting ? fmt(heater.internal_temperature_c, 1, '°C') : '—'}
        source={source === 'heater_temperature'}
      />
      <Readout label="Heater" value={reporting ? fmt(heater.heater_temperature_c, 1, '°C') : '—'} />
      <Readout label="Voltage" value={reporting ? fmt(heater.voltage_v, 1, 'V') : '—'} />
      <Readout label="Fan" value={reporting ? fmt(heater.fan_rpm, 0, 'rpm') : '—'} />
      <Readout label="Fuel pump" value={reporting ? fmt(heater.fuel_pump_hz, 1, 'Hz') : '—'} />
    </>
  )
}
