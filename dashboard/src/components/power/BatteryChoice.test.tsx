import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vite-plus/test'
import { CommandsContext } from '@/hooks/useCommands'
import { LiveVanContext } from '@/hooks/useLiveVan'
import { testLiveVan } from '@/test/liveVan'
import type { Battery, Commands, RenewvanBusState } from '@/types'
import { BatteryChoiceButton, BatteryChoiceGroups, BatteryChoiceList } from './BatteryChoice'

const house: Battery = {
  driver: 'venus',
  soc_pct: 83,
  voltage_v: 13.3,
  current_a: -2,
  power_w: -26,
}
const bank: Battery = { name: 'Bank', soc_pct: 61, voltage_v: 13.1, current_a: 1, power_w: 13 }
const input = { name: 'Orion XS input', kind: 'starter', voltage_v: 12.6 } as Battery
const aux = { name: 'SmartShunt aux', kind: 'starter', voltage_v: 12.5 } as Battery

const drivers: RenewvanBusState['drivers'] = {
  venus: {
    info: {
      driver: 'venus',
      product: 'Venus',
      source: 'MQTT',
      publishes: ['battery'],
      version: '1',
    },
    health: 'online',
  },
}

function draw(
  node: React.ReactNode,
  batteries: Record<string, Partial<Battery>>,
  choice: { primaryBattery?: string | null; starterBattery?: string | null } = {},
) {
  const commands = { setPrimaryBattery: vi.fn(), setStarterBattery: vi.fn() }
  const van = testLiveVan({ batteries, drivers }, choice)
  render(
    <CommandsContext.Provider value={commands as unknown as Commands}>
      <LiveVanContext.Provider value={van}>{node}</LiveVanContext.Provider>
    </CommandsContext.Provider>,
  )
  return { commands, user: userEvent.setup() }
}

const both = { '512': house, wattcycle: bank, 'hq-input': input, 'if02-aux': aux }
const radios = (name: string) =>
  within(screen.getByRole('radiogroup', { name })).getAllByRole('radio')

describe('BatteryChoiceList: the Primary battery', () => {
  it('offers Auto and each leisure battery, labelled like its card, with the selection marked', () => {
    draw(<BatteryChoiceList choice="primary" />, both, { primaryBattery: 'wattcycle' })

    const all = radios('Primary battery')
    expect(all.map((radio) => radio.closest('label')?.textContent)).toEqual([
      'Auto',
      'Venus · 512',
      'Bank',
    ])
    expect(all.map((radio) => (radio as HTMLInputElement).checked)).toEqual([false, false, true])
    expect(screen.getByText('Reading from Bank')).toBeInTheDocument()
  })

  it('marks Auto and says what it reads: the first battery by id', () => {
    draw(<BatteryChoiceList choice="primary" />, both)

    expect(screen.getByRole('radio', { name: 'Auto' })).toBeChecked()
    expect(screen.getByText('Reading from Venus · 512')).toBeInTheDocument()
  })

  it('publishes the exact choice, and nothing for the one already selected', async () => {
    const { commands, user } = draw(<BatteryChoiceList choice="primary" />, both)

    await user.click(screen.getByRole('radio', { name: 'Auto' }))
    expect(commands.setPrimaryBattery).not.toHaveBeenCalled()

    await user.click(screen.getByRole('radio', { name: 'Bank' }))
    expect(commands.setPrimaryBattery).toHaveBeenCalledExactlyOnceWith('wattcycle')
  })

  it.each([
    ['absent', {}],
    ['not fully arrived', { gone: { soc_pct: 50 } }],
  ])('notes the fallback when the selected battery is %s', (_, extra) => {
    draw(<BatteryChoiceList choice="primary" />, { ...both, ...extra }, { primaryBattery: 'gone' })

    expect(screen.getByText('gone is not available, using Venus · 512')).toBeInTheDocument()
  })
})

describe('BatteryChoiceList: the Starter battery', () => {
  it('offers Auto and each starter battery only, and publishes the choice', async () => {
    const { commands, user } = draw(<BatteryChoiceList choice="starter" />, both)

    expect(radios('Starter battery').map((radio) => radio.closest('label')?.textContent)).toEqual([
      'Auto',
      'Orion XS input',
      'SmartShunt aux',
    ])
    expect(screen.getByText('Reading from Orion XS input')).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: 'SmartShunt aux' }))
    expect(commands.setStarterBattery).toHaveBeenCalledExactlyOnceWith('if02-aux')
  })
})

describe('BatteryChoiceButton', () => {
  it('opens the choice from the battery it reads', async () => {
    const { user } = draw(
      <BatteryChoiceButton choice="starter">Orion XS input</BatteryChoiceButton>,
      both,
    )

    await user.click(
      screen.getByRole('button', { name: 'Orion XS input, choose the starter battery' }),
    )

    expect(screen.getByRole('radiogroup', { name: 'Starter battery' })).toBeInTheDocument()
  })

  it('opens with a single instance, so the choice is always findable', () => {
    draw(<BatteryChoiceButton choice="starter">Orion XS input</BatteryChoiceButton>, {
      '512': house,
      'hq-input': input,
    })

    expect(
      screen.getByRole('button', { name: 'Orion XS input, choose the starter battery' }),
    ).toBeInTheDocument()
  })

  it('is just the name while the van has no instance of that kind', () => {
    draw(<BatteryChoiceButton choice="starter">Orion XS input</BatteryChoiceButton>, {
      '512': house,
    })

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText('Orion XS input')).toBeInTheDocument()
  })
})

describe('BatteryChoiceGroups', () => {
  it('offers both choices in Settings, each while the van has an instance of its kind', () => {
    draw(<BatteryChoiceGroups />, { '512': house, 'hq-input': input })

    expect(radios('Primary battery').map((radio) => radio.getAttribute('value'))).toEqual([
      'auto',
      '512',
    ])
    expect(radios('Starter battery').map((radio) => radio.getAttribute('value'))).toEqual([
      'auto',
      'hq-input',
    ])
  })

  it('leaves out a choice the van has no instance for', () => {
    draw(<BatteryChoiceGroups />, { '512': house })

    expect(screen.queryByRole('radiogroup', { name: 'Starter battery' })).not.toBeInTheDocument()
  })
})
