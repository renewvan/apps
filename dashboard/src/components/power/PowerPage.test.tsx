import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test'
import { stubMatchMedia, type MatchMediaStub } from '@/test/matchMedia'
import { testLiveVan } from '@/test/liveVan'
import { LiveVanContext } from '@/hooks/useLiveVan'
import type { Battery, Charger, RenewvanBusState, Solar } from '@/types'
import { PowerPage as Page } from './PowerPage'

/** The Power page over a Live van drawn from these records, the Primary battery choice and Drivers. */
function PowerPage({
  batteries,
  solar,
  chargers,
  primaryBatterySelection,
  drivers,
  ...props
}: Parameters<typeof Page>[0] & {
  batteries: Record<string, Partial<Battery>>
  solar: Record<string, Partial<Solar>>
  chargers: Record<string, Partial<Charger>>
  primaryBatterySelection?: string
  drivers?: RenewvanBusState['drivers']
}) {
  const van = testLiveVan(
    { batteries, solar, chargers, drivers },
    { primaryBattery: primaryBatterySelection ?? null },
  )
  return (
    <LiveVanContext.Provider value={van}>
      <Page {...props} />
    </LiveVanContext.Provider>
  )
}

/** jsdom has no `ResizeObserver`, which the Tiles layout measures its links with. */
class StubResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const KIOSK_WIDTH = 800
const JUST_BELOW_KIOSK_WIDTH = 799

let viewport: MatchMediaStub

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', StubResizeObserver)
  viewport = stubMatchMedia(KIOSK_WIDTH)
})

afterEach(() => {
  vi.unstubAllGlobals()
  viewport.restore()
})

const battery: Battery = { soc_pct: 83, voltage_v: 13.6, current_a: 69.9, power_w: 950 }
const sun: Solar = { power_w: 1850, battery_voltage_v: 13.4 }
const none: Record<string, Partial<Charger>> = {}

describe('PowerPage', () => {
  it('draws the Tiles layout when asked for tiles', () => {
    render(
      <PowerPage
        batteries={{ house: battery }}
        solar={{ roof: sun }}
        chargers={none}
        layout="tiles"
      />,
    )

    expect(screen.getByTestId('power-tiles')).toBeInTheDocument()
    expect(screen.queryByTestId('power-orbs')).not.toBeInTheDocument()
  })

  describe('the starter battery', () => {
    const orion: Partial<Charger> = {
      voltage_v: 13,
      power_w: 240,
      source: 'alternator',
      input_voltage_v: 12.4,
    }
    const tiles = () =>
      render(
        <PowerPage
          batteries={{ house: battery }}
          solar={{ roof: sun }}
          chargers={{ orion }}
          layout="van-tiles"
        />,
      )
    afterEach(() => window.localStorage.removeItem('renewvan-dashboard-show-starter'))

    it('is a line in the Alternator tile by default', () => {
      tiles()
      expect(screen.getByTestId('power-source-alternator')).toHaveTextContent('Starter 12.4 V')
    })

    it('is an orb of its own in Van orbs, and gone when Settings hides it', () => {
      const orbs = () =>
        render(
          <PowerPage
            batteries={{ house: battery }}
            solar={{ roof: sun }}
            chargers={{ orion }}
            layout="van-orbs"
          />,
        )
      const first = orbs()
      expect(screen.getByTestId('power-starter-orb')).toBeInTheDocument()
      first.unmount()

      window.localStorage.setItem('renewvan-dashboard-show-starter', 'false')
      orbs()
      expect(screen.queryByTestId('power-starter-orb')).not.toBeInTheDocument()
    })

    it('is left out of the layout when Settings hides it', () => {
      window.localStorage.setItem('renewvan-dashboard-show-starter', 'false')
      tiles()
      expect(screen.queryByText(/Starter/)).not.toBeInTheDocument()
    })
  })

  it('draws the Orbs layout when asked for orbs', () => {
    render(
      <PowerPage
        batteries={{ house: battery }}
        solar={{ roof: sun }}
        chargers={none}
        layout="orbs"
      />,
    )

    expect(screen.getByTestId('power-orbs')).toBeInTheDocument()
    expect(screen.queryByTestId('power-tiles')).not.toBeInTheDocument()
  })

  it('shows the same numbers in both layouts', () => {
    const props = { batteries: { house: battery }, solar: { roof: sun }, chargers: none }

    const tiles = render(<PowerPage {...props} layout="tiles" />)
    expect(screen.getByText('83')).toBeInTheDocument()
    expect(screen.getByText('900')).toBeInTheDocument()
    tiles.unmount()

    render(<PowerPage {...props} layout="orbs" />)
    expect(screen.getByText('83')).toBeInTheDocument()
    expect(screen.getByText('900')).toBeInTheDocument()
  })

  it.each(['tiles', 'orbs'] as const)(
    'says "No data yet" in the %s layout until the battery has published, never a number',
    (layout) => {
      render(
        <PowerPage
          batteries={{ house: { soc_pct: 83 } }}
          solar={{ roof: sun }}
          chargers={none}
          layout={layout}
        />,
      )

      expect(screen.getByRole('status')).toHaveTextContent('No data yet')
      expect(screen.queryByTestId('power-tiles')).not.toBeInTheDocument()
      expect(screen.queryByTestId('power-orbs')).not.toBeInTheDocument()
    },
  )

  describe('with two batteries', () => {
    const bank = { driver: 'wattcycle', ...battery, soc_pct: 61 }
    const house = { driver: 'venus', name: 'House', ...battery, soc_pct: 83 }
    // Two Drivers on the bus, each named from its key (`Venus`, `Wattcycle`).
    const drivers = { venus: {}, wattcycle: {} }
    const page = (
      batteries: Record<string, Partial<Battery>>,
      primaryBatterySelection?: string,
    ) => (
      <PowerPage
        batteries={batteries}
        primaryBatterySelection={primaryBatterySelection}
        drivers={drivers}
        solar={{}}
        chargers={none}
        layout="tiles"
      />
    )

    it('reads the same battery whichever one arrived first (Auto: first by id)', () => {
      const first = render(page({ '512': house, wattcycle: bank }, 'auto'))
      expect(screen.getByText('83')).toBeInTheDocument()
      first.unmount()

      render(page({ wattcycle: bank, '512': house }, 'auto'))
      expect(screen.getByText('83')).toBeInTheDocument()
    })

    it('follows the selected instance and names it under the layout', () => {
      render(page({ '512': house, wattcycle: bank }, 'wattcycle'))

      expect(screen.getByText('61')).toBeInTheDocument()
      expect(screen.queryByText('83')).not.toBeInTheDocument()
      expect(screen.getByTestId('power-battery-source')).toHaveTextContent(
        'Battery: Wattcycle · wattcycle',
      )
    })

    it('falls back to Auto while the selected instance is not on the bus', () => {
      render(page({ '512': house, wattcycle: bank }, 'gone'))

      expect(screen.getByText('83')).toBeInTheDocument()
      expect(screen.getByTestId('power-battery-source')).toHaveTextContent('Battery: House')
    })

    it('names a single battery too, so its choice is always findable', () => {
      render(page({ '512': house }, 'auto'))

      expect(screen.getByTestId('power-battery-source')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: /choose the primary battery/ })).toBeInTheDocument()
    })

    it('keeps the choice open while the chosen battery is silent, so it can be undone', () => {
      render(page({ '512': house, wattcycle: { soc_pct: 61 } }, 'wattcycle'))

      expect(screen.getByTestId('power-battery-source')).toHaveTextContent('Battery: House')
      expect(screen.getByRole('button', { name: /choose the primary battery/ })).toBeInTheDocument()
    })

    describe('the starter battery line', () => {
      const starters = {
        '512': house,
        'hq-input': { kind: 'starter', name: 'Orion XS input', voltage_v: 12.6 },
        'if02-aux': { kind: 'starter', name: 'SmartShunt aux', voltage_v: 12.5 },
      } as Record<string, Partial<Battery>>
      afterEach(() => window.localStorage.removeItem('renewvan-dashboard-show-starter'))

      it('names the starter battery read, with two to choose between', () => {
        render(page(starters, 'auto'))

        expect(screen.getByTestId('power-starter-source')).toHaveTextContent(
          'Starter battery: Orion XS input',
        )
      })

      it('is gone while this browser hides the starter battery', () => {
        window.localStorage.setItem('renewvan-dashboard-show-starter', 'false')
        render(page(starters, 'auto'))

        expect(screen.queryByTestId('power-starter-source')).not.toBeInTheDocument()
      })
    })
  })

  describe('the battery tile in the Tiles layout', () => {
    const tiles = (house: Battery) =>
      render(<PowerPage batteries={{ house }} solar={{}} chargers={none} layout="tiles" />)

    it('shows a discharging battery with its current and power signed, as Venus does', () => {
      tiles({ soc_pct: 98, voltage_v: 13.29, current_a: -0.8, power_w: -11 })

      expect(screen.getByText('Discharging')).toBeInTheDocument()
      expect(screen.getByText('13.29 V')).toBeInTheDocument()
      expect(screen.getByText('-0.8 A')).toBeInTheDocument()
      expect(screen.getByText('-11 W')).toBeInTheDocument()
    })

    it('shows a charging battery with positive readings', () => {
      tiles({ soc_pct: 83, voltage_v: 13.6, current_a: 69.9, power_w: 950 })

      expect(screen.getByText('Charging')).toBeInTheDocument()
      expect(screen.getByText('69.9 A')).toBeInTheDocument()
      expect(screen.getByText('950 W')).toBeInTheDocument()
    })

    it('says Idle for a battery that is neither charging nor discharging', () => {
      tiles({ soc_pct: 100, voltage_v: 13.5, current_a: 0, power_w: 0 })

      expect(screen.getByText('Idle')).toBeInTheDocument()
    })

    it("shows the time to go in the Start page's format, and only when the battery publishes it", () => {
      const first = tiles({
        soc_pct: 72,
        voltage_v: 12.6,
        current_a: -57,
        power_w: -720,
        time_to_go_s: 5 * 3_600 + 12 * 60 + 59,
      })
      // Two largest units, truncated: not "5 h 12 min", and not rounded up to 5h 13m.
      expect(screen.getByText('5h 12m')).toBeInTheDocument()
      first.unmount()

      tiles({ soc_pct: 72, voltage_v: 12.6, current_a: -57, power_w: -720 })
      expect(screen.queryByText(/\d+[dhm]\b/)).not.toBeInTheDocument()
    })
  })

  describe('the Solar orb in the Van orbs layout', () => {
    it('draws no harvest history, though the controller publishes one', () => {
      render(
        <PowerPage
          batteries={{ house: battery }}
          solar={{
            roof: { power_w: 412, battery_voltage_v: 13.4, yield_history_wh: [210, 180, 190] },
          }}
          chargers={none}
          layout="van-orbs"
        />,
      )
      expect(screen.getByTestId('power-van-orbs')).toBeInTheDocument()
      expect(screen.queryByRole('img', { name: /Solar harvest/ })).not.toBeInTheDocument()
    })
  })

  describe('the Solar tile in the Tiles layout', () => {
    const page = (solar: Record<string, Partial<Solar>>) => (
      <PowerPage batteries={{ house: battery }} solar={solar} chargers={none} layout="tiles" />
    )

    describe('the harvest history', () => {
      const roof = (history?: (number | null)[]): Record<string, Partial<Solar>> => ({
        roof: { power_w: 412, battery_voltage_v: 13.4, yield_history_wh: history },
      })

      it('charts the last ten days of the controller log inside the Solar tile', () => {
        render(page(roof([210, 180, 190, 140, 160, 130, 10, 0, 0, 0, 40, 300])))

        const chart = screen.getByRole('img', { name: 'Solar harvest, last 10 days' })
        expect(chart.closest('[data-testid="power-tiles"]')).not.toBeNull()
        expect(screen.getAllByTestId('solar-history-day')).toHaveLength(10)
      })

      it('reads back each day for assistive tech, newest first, in kWh', () => {
        render(page(roof([210, 1840, null])))

        expect(screen.getByRole('img', { name: 'Solar harvest, last 3 days' })).toHaveAttribute(
          'aria-description',
          'today: 0.2 kWh, yesterday: 1.8 kWh, 2 days ago: no data',
        )
      })

      it('marks a day the controller has no data for as a gap, not as a zero', () => {
        render(page(roof([210, null, 0])))

        const days = screen.getAllByTestId('solar-history-day')
        // Oldest first: [0 Wh two days ago, null yesterday, 210 Wh today].
        expect(days.map((d) => d.dataset.gap)).toEqual([undefined, 'true', undefined])
      })

      it('draws no chart while the controller has published no history', () => {
        render(page(roof(undefined)))

        expect(screen.queryByRole('img', { name: /Solar harvest/ })).not.toBeInTheDocument()
      })

      it('draws no chart until the controller has published its required fields', () => {
        render(page({ roof: { power_w: 412, yield_history_wh: [210, 180] } }))

        expect(screen.queryByRole('img', { name: /Solar harvest/ })).not.toBeInTheDocument()
      })

      it('draws no chart when there is no solar controller at all', () => {
        render(page({}))

        expect(screen.queryByRole('img', { name: /Solar harvest/ })).not.toBeInTheDocument()
      })
    })
  })
})

describe('PowerPage BMS alert', () => {
  const faulty: Battery = { ...battery, protections: ['short_circuit', 'cell_imbalance'] }
  const layouts = ['tiles', 'orbs', 'van-tiles', 'van-orbs'] as const

  it.each(layouts)('names the active protections on the battery in the %s layout', (layout) => {
    render(
      <PowerPage
        batteries={{ house: faulty }}
        solar={{ roof: sun }}
        chargers={none}
        layout={layout}
      />,
    )

    const alert = screen.getByTestId('bms-alert')
    expect(alert).toHaveTextContent('Short circuit')
    expect(alert).toHaveTextContent('Cell imbalance')
    expect(alert).toHaveAttribute('data-tone', 'danger')
  })

  it('is amber when only advisory protections are active', () => {
    render(
      <PowerPage
        batteries={{ house: { ...battery, protections: ['cell_imbalance'] } }}
        solar={{ roof: sun }}
        chargers={none}
        layout="tiles"
      />,
    )
    expect(screen.getByTestId('bms-alert')).toHaveAttribute('data-tone', 'warning')
  })

  it.each([undefined, []])('shows nothing while protections are %j', (protections) => {
    render(
      <PowerPage
        batteries={{ house: { ...battery, protections } }}
        solar={{ roof: sun }}
        chargers={none}
        layout="tiles"
      />,
    )
    expect(screen.queryByTestId('bms-alert')).not.toBeInTheDocument()
  })

  it('never shows allow_charge / allow_discharge', () => {
    render(
      <PowerPage
        batteries={{ house: { ...battery, allow_charge: false, allow_discharge: false } }}
        solar={{ roof: sun }}
        chargers={none}
        layout="tiles"
      />,
    )
    expect(screen.queryByTestId('bms-alert')).not.toBeInTheDocument()
  })

  it('reads the Primary battery only, never a sibling instance', () => {
    render(
      <PowerPage
        batteries={{ a: battery, b: faulty }}
        primaryBatterySelection="a"
        solar={{ roof: sun }}
        chargers={none}
        layout="tiles"
      />,
    )
    expect(screen.queryByTestId('bms-alert')).not.toBeInTheDocument()
  })
})

describe('PowerPage on a phone', () => {
  const history = [2140, 1800, 0, null, 900]
  const withHistory: Solar = { ...sun, yield_today_wh: 2140, yield_history_wh: history }
  const phone = (solar: Record<string, Partial<Solar>>, layout: 'tiles' | 'orbs' = 'tiles') => {
    viewport.setViewportWidth(JUST_BELOW_KIOSK_WIDTH)
    return render(
      <PowerPage batteries={{ house: battery }} solar={solar} chargers={none} layout={layout} />,
    )
  }

  it('is two cards: the flow, then the solar controller', () => {
    phone({ roof: withHistory })
    const page = screen.getByTestId('pane-power')

    const titles = [...page.children].map(
      (card) => card.querySelector('[class*="card__header"]')?.textContent,
    )
    // The flow card's header also holds the battery choice's button.
    expect(titles).toEqual([expect.stringMatching(/^Power/), 'Solar production'])
  })

  it('charts the harvest in the Solar card, not inside the flow card', () => {
    phone({ roof: withHistory }, 'tiles')
    const [flowCard, solarCard] = [...screen.getByTestId('pane-power').children] as HTMLElement[]

    expect(within(solarCard).getAllByTestId('solar-history-day')).toHaveLength(history.length)
    expect(within(flowCard).queryByTestId('solar-history-day')).not.toBeInTheDocument()
  })

  it('draws a card-sized flow in place of the kiosk Tiles grid, which clips at a phone width', () => {
    phone({ roof: withHistory }, 'tiles')

    expect(screen.getByTestId('power-van-tiles')).toBeInTheDocument()
    expect(screen.queryByTestId('power-tiles')).not.toBeInTheDocument()
  })

  it('has no Solar card for a van without a complete solar controller', () => {
    phone({})

    expect(screen.getByTestId('pane-power').children).toHaveLength(1)
    expect(screen.queryByTestId('solar-card')).not.toBeInTheDocument()
  })

  it('says no data yet in the flow card until the battery has published', () => {
    viewport.setViewportWidth(JUST_BELOW_KIOSK_WIDTH)
    render(
      <PowerPage
        batteries={{ house: { soc_pct: 83 } }}
        solar={{ roof: withHistory }}
        chargers={none}
        layout="orbs"
      />,
    )

    expect(screen.getByText('No data yet')).toBeInTheDocument()
    expect(screen.queryByTestId('power-orbs')).not.toBeInTheDocument()
  })

  describe('opening a source', () => {
    const mains: Charger = { voltage_v: 13.8, power_w: 400, source: 'ac' }
    const props = {
      batteries: { house: battery },
      solar: { roof: sun },
      chargers: { mains },
    }

    it.each(['tiles', 'orbs', 'van-tiles', 'van-orbs'] as const)(
      'opens the solar controller and the shore charger in the %s layout',
      async (layout) => {
        const onOpenInstance = vi.fn()
        render(<PowerPage {...props} layout={layout} onOpenInstance={onOpenInstance} />)

        await userEvent.click(screen.getByRole('button', { name: /Solar/ }))
        await userEvent.click(screen.getByRole('button', { name: /Shore/ }))

        expect(onOpenInstance.mock.calls).toEqual([['solar:roof'], ['charger:mains']])
      },
    )

    it.each(['tiles', 'orbs', 'van-tiles', 'van-orbs'] as const)(
      'opens the battery in the %s layout',
      async (layout) => {
        const onOpenInstance = vi.fn()
        render(<PowerPage {...props} layout={layout} onOpenInstance={onOpenInstance} />)

        await userEvent.click(
          screen.getByRole('button', {
            // The battery's node, not the choice under the flow ("Battery: house, choose …").
            name: (name) => name.includes('Battery') && !name.includes('choose'),
          }),
        )

        expect(onOpenInstance).toHaveBeenCalledExactlyOnceWith('battery:house')
      },
    )

    it.each(['tiles', 'orbs', 'van-tiles', 'van-orbs'] as const)(
      'draws plain readouts in the %s layout when nothing can open a device',
      (layout) => {
        render(<PowerPage {...props} layout={layout} />)

        expect(screen.queryByRole('button', { name: /Solar/ })).not.toBeInTheDocument()
      },
    )
  })
})

describe('PowerPage with a Silent BlueSmart', () => {
  // A Victron BlueSmart AC charger without shore power: its Driver keeps the identity retained and
  // clears the live values, `voltage_v` among them.
  const BLUESMART: Partial<Charger> = { driver: 'vedirect', name: 'BlueSmart IP22', source: 'ac' }
  const ORION: Charger = {
    driver: 'vedirect',
    name: 'Orion XS',
    source: 'alternator',
    voltage_v: 13.9,
    power_w: 240,
    charge_state: 'bulk',
  }
  const vedirect = (health: 'online' | 'offline') => ({
    vedirect: {
      info: {
        driver: 'vedirect',
        product: 'VE.Direct',
        source: 'test',
        version: '1',
        publishes: ['charger'],
      },
      health,
    },
  })
  const page = (
    layout: 'tiles' | 'orbs' | 'van-tiles' | 'van-orbs',
    chargers: Record<string, Partial<Charger>> = { bluesmart: BLUESMART },
    health: 'online' | 'offline' = 'online',
  ) =>
    render(
      <PowerPage
        batteries={{ house: battery }}
        solar={{ roof: sun }}
        chargers={chargers}
        drivers={vedirect(health)}
        layout={layout}
      />,
    )

  describe('the Chargers card', () => {
    // A phone-only card: the kiosk's flow already shows each charger as a source.
    beforeEach(() => viewport.setViewportWidth(JUST_BELOW_KIOSK_WIDTH))

    it('lists the Silent BlueSmart as Off', () => {
      page('van-orbs')
      const card = screen.getByRole('list', { name: 'Chargers' })
      expect(within(card).getByText('BlueSmart IP22')).toBeInTheDocument()
      expect(within(card).getByText('Shore power')).toBeInTheDocument()
      expect(within(card).getByText('Off')).toBeInTheDocument()
      expect(within(card).queryByText(/0 W/)).not.toBeInTheDocument()
    })

    it('reads it as Driver offline while its Driver is offline', () => {
      page('van-orbs', { bluesmart: BLUESMART }, 'offline')
      const card = screen.getByRole('list', { name: 'Chargers' })
      expect(within(card).getByText('Driver offline')).toBeInTheDocument()
    })

    it('shows a reporting charger with its power, source and charge stage', () => {
      page('van-orbs', { bluesmart: BLUESMART, orion: ORION })
      const card = screen.getByRole('list', { name: 'Chargers' })
      expect(within(card).getByText('Orion XS')).toBeInTheDocument()
      expect(within(card).getByText('Alternator · Bulk')).toBeInTheDocument()
      expect(within(card).getByText('240 W')).toBeInTheDocument()
    })

    it('is a card of its own, after the flow', () => {
      page('van-orbs')
      const titles = [...screen.getByTestId('pane-power').children].map(
        (card) => card.querySelector('[class*="card__header"]')?.textContent,
      )
      expect(titles).toEqual([expect.stringMatching(/^Power/), 'Chargers', 'Solar production'])
    })

    it('is not drawn on a van with no charger', () => {
      page('van-orbs', {})
      expect(screen.queryByRole('list', { name: 'Chargers' })).not.toBeInTheDocument()
    })

    it('is not on the kiosk', () => {
      viewport.setViewportWidth(KIOSK_WIDTH)
      page('van-orbs', { bluesmart: BLUESMART, orion: ORION })
      expect(screen.queryByRole('list', { name: 'Chargers' })).not.toBeInTheDocument()
    })
  })

  describe('the flow', () => {
    it.each(['tiles', 'orbs', 'van-tiles', 'van-orbs'] as const)(
      'keeps Shore power as Off in the %s layout, with no watts',
      (layout) => {
        page(layout)
        const shore = screen.getByTestId('power-source-shore')
        expect(shore).toHaveTextContent('Shore power')
        expect(shore).toHaveTextContent('Off')
        expect(shore).not.toHaveTextContent(/\d/)
        expect(shore).toHaveAttribute('data-state', 'silent')
      },
    )

    it.each(['van-tiles', 'van-orbs'] as const)(
      'draws no wire from a Silent source in the %s layout',
      (layout) => {
        page(layout)
        expect(screen.getByTestId('power-wire-solar')).toBeInTheDocument()
        expect(screen.queryByTestId('power-wire-shore')).not.toBeInTheDocument()
      },
    )

    it('reads Driver offline in the flow while the Driver is offline', () => {
      page('van-orbs', { bluesmart: BLUESMART }, 'offline')
      expect(screen.getByTestId('power-source-shore')).toHaveTextContent('Driver offline')
      expect(screen.getByTestId('power-source-shore')).toHaveAttribute('data-state', 'unknown')
    })

    it('draws no Shore source on a van with no charger', () => {
      page('van-orbs', {})
      expect(screen.queryByTestId('power-source-shore')).not.toBeInTheDocument()
    })
  })
})
