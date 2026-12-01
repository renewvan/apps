import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { stubMatchMedia, type MatchMediaStub } from '@/test/matchMedia'
import { testLiveVan, type TestBusState } from '@/test/liveVan'
import { LiveVanContext } from '@/hooks/useLiveVan'
import type { RenewvanBusState, TemperatureSensor } from '@/types'
import { EntityIconsContext } from '@/hooks/useEntityIcon'
import { TemperaturePage } from './TemperaturePage'

const KIOSK_WIDTH = 800
const JUST_BELOW_KIOSK_WIDTH = 799

const INDOOR: TemperatureSensor = {
  name: 'Indoor',
  unit: 'C',
  source: 'w1',
  temperature_c: 21.4,
  status: 'ok',
}
const OUTDOOR: TemperatureSensor = {
  name: 'Outdoor',
  unit: 'C',
  source: 'w1',
  temperature_c: -3.2,
  status: 'ok',
}
const LOST: TemperatureSensor = {
  name: 'Fridge',
  unit: 'C',
  source: 'w1',
  temperature_c: 4,
  status: 'disconnected',
}

let viewport: MatchMediaStub
function renderAt(
  width: number,
  temperatures: Record<string, TemperatureSensor> = {},
  onOpenTemperature?: (id: string) => void,
  entityIcons: Record<string, string> = {},
  drivers: RenewvanBusState['drivers'] = {},
) {
  viewport = stubMatchMedia(width)
  return render(
    <EntityIconsContext.Provider value={entityIcons}>
      <LiveVanContext.Provider value={testLiveVan({ temperatures, drivers })}>
        <TemperaturePage onOpenTemperature={onOpenTemperature} />
      </LiveVanContext.Provider>
    </EntityIconsContext.Provider>,
  )
}

afterEach(() => {
  cleanup()
  viewport.restore()
  window.history.replaceState(null, '', '/')
})

describe('TemperaturePage', () => {
  it('lists every sensor, coldest first', () => {
    renderAt(KIOSK_WIDTH, { indoor: INDOOR, outdoor: OUTDOOR, fridge: LOST })
    expect(screen.getAllByText(/^(Outdoor|Indoor|Fridge)$/).map((el) => el.textContent)).toEqual([
      'Outdoor',
      'Indoor',
      'Fridge',
    ])
  })

  it('shows one-decimal °C, and no reading for a sensor that is not ok', () => {
    renderAt(KIOSK_WIDTH, { indoor: INDOOR, outdoor: OUTDOOR, fridge: LOST })
    expect(screen.getByText('21.4°')).toBeInTheDocument()
    expect(screen.getByText('-3.2°')).toBeInTheDocument()
    expect(screen.getByText('--°')).toBeInTheDocument()
    expect(screen.getByText('No reading')).toBeInTheDocument()
  })

  it('keeps a probe that publishes no status, as Not reporting', () => {
    // Its Driver kept the identity retained; no live value has come.
    const silent = { name: 'Outdoor', unit: 'C', source: 'w1' } as TemperatureSensor
    renderAt(KIOSK_WIDTH, { outdoor: silent })
    expect(screen.getByText('Outdoor')).toBeInTheDocument()
    expect(screen.getByText('Not reporting')).toBeInTheDocument()
  })

  it('reads such a probe as Driver offline while its Driver is offline', () => {
    const silent = { name: 'Outdoor', unit: 'C', source: 'w1', driver: 'temperature' }
    renderAt(
      JUST_BELOW_KIOSK_WIDTH,
      { outdoor: silent as TemperatureSensor },
      undefined,
      {},
      { temperature: { health: 'offline' } },
    )
    expect(screen.getByText('Driver offline')).toBeInTheDocument()
  })

  it('says so when no sensor has been found', () => {
    renderAt(KIOSK_WIDTH)
    expect(screen.getByText('No temperature sensors yet.')).toBeInTheDocument()
  })
})

describe('TemperaturePage probe icon', () => {
  it('draws the icon picked for a probe on its thermometer, else the thermometer', () => {
    const { container } = renderAt(KIOSK_WIDTH, { outdoor: OUTDOOR, indoor: INDOOR }, undefined, {
      'temperature/outdoor': 'Refrigerator',
    })

    expect(container.querySelectorAll('.lucide-refrigerator')).toHaveLength(1)
    expect(container.querySelectorAll('.lucide-thermometer').length).toBeGreaterThanOrEqual(1)
  })
})

describe('TemperaturePage thermometers', () => {
  it.each([KIOSK_WIDTH, JUST_BELOW_KIOSK_WIDTH])(
    'opens the sensor in Settings when its thermometer is tapped at %ipx',
    async (width) => {
      const user = userEvent.setup()
      const onOpen = vi.fn()
      renderAt(width, { indoor: INDOOR, outdoor: OUTDOOR }, onOpen)
      await user.click(screen.getByRole('button', { name: `${OUTDOOR.name} settings` }))
      expect(onOpen).toHaveBeenCalledWith('outdoor')
    },
  )
})

describe('Temperature page comfort badge', () => {
  // The thresholds are `temperatureBand`'s (core); the page shows its label.
  it.each([
    [9.9, 'Cold'],
    [26, 'Warm'],
  ])('labels %s °C as %s', (temperature_c, label) => {
    renderAt(KIOSK_WIDTH, { indoor: { ...INDOOR, temperature_c } })
    expect(screen.getByText(label)).toBeInTheDocument()
  })
})

describe("TemperaturePage: the heater's external probe", () => {
  const HEATER = {
    driver: 'autoterm',
    name: 'Heater',
    phase: 'off',
    internal_temperature_c: 18,
    external_temperature_c: 5,
  } as const
  const AUTOTERM: RenewvanBusState['drivers'] = {
    autoterm: {
      info: {
        driver: 'autoterm',
        product: 'Autoterm',
        source: 'test',
        version: 'v1.0.0',
        publishes: ['heater'],
      },
      health: 'online',
    },
  }

  function renderWithHeater(heaters: TestBusState['heaters'], onOpenHeater = vi.fn()) {
    viewport = stubMatchMedia(KIOSK_WIDTH)
    render(
      <LiveVanContext.Provider
        value={testLiveVan({ temperatures: { indoor: INDOOR }, heaters, drivers: AUTOTERM })}
      >
        <TemperaturePage onOpenTemperature={vi.fn()} onOpenHeater={onOpenHeater} />
      </LiveVanContext.Provider>,
    )
    return onOpenHeater
  }

  it('lists the External probe after the probes, never the Internal sensor', () => {
    renderWithHeater({ cabin: HEATER })
    expect(screen.getByRole('img', { name: 'Heater External: 5.0 degrees Celsius' })).toBeVisible()
    expect(screen.queryByText(/Internal/)).not.toBeInTheDocument()
  })

  it('lists none while no external probe is fitted', () => {
    renderWithHeater({ cabin: { ...HEATER, external_temperature_c: undefined } })
    expect(screen.queryByText(/^Heater /)).not.toBeInTheDocument()
  })

  it('lists none without a heater', () => {
    renderWithHeater({})
    expect(screen.queryByText(/^Heater /)).not.toBeInTheDocument()
  })

  it('opens Settings › Heater when it is tapped', async () => {
    const user = userEvent.setup()
    const onOpenHeater = renderWithHeater({ cabin: HEATER })
    await user.click(screen.getByRole('button', { name: 'Heater External settings' }))
    expect(onOpenHeater).toHaveBeenCalledOnce()
  })
})
