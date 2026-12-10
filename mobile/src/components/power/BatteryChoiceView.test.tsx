import { fireEvent, render, screen } from '@testing-library/react-native'
import { emptyRenewvanBusState, type Battery } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { BatteryChoiceView } from './BatteryChoiceView'

jest.mock('@/components/native')

// The settings kit's screen chrome is the router's; this view never navigates.
jest.mock('expo-router', () => ({ Stack: { Screen: () => null }, router: { push: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))

// Icons are drawing only; lucide ships ES modules Jest does not transform.
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))

// The light theme; uniwind's runtime needs the native styling Jest does not have.
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))

const mockCommands = { setPrimaryBattery: jest.fn(), setStarterBattery: jest.fn() }
jest.mock('@/bus/commands', () => ({ useCommands: () => mockCommands }))

// The real Live van, drawn from this bus.
let mockBus: Record<string, unknown>
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))

const leisure = (name: string): Battery => ({
  name,
  soc_pct: 80,
  voltage_v: 13.2,
  current_a: 1,
  power_w: 13,
})
const starter = (name: string) => ({ name, kind: 'starter', voltage_v: 12.6 }) as Battery

function van(starterBattery: string | null) {
  mockBus = {
    state: {
      ...emptyRenewvanBusState,
      batteries: {
        shunt: leisure('SmartShunt'),
        bms: leisure('WattCycle'),
        'hq-input': starter('Orion XS input'),
        'if02-aux': starter('SmartShunt aux'),
      },
    },
    status: 'connected',
    settled: true,
    primaryBattery: null,
    starterBattery,
    relayGroups: {},
    relayGroupList: null,
    relayOrder: [],
    demoMode: false,
    winterMode: false,
  }
}

const draw = (choice: 'primary' | 'starter') =>
  render(
    <LiveVanProvider>
      <BatteryChoiceView choice={choice} />
    </LiveVanProvider>,
  )

describe('BatteryChoiceView', () => {
  it('offers only the starter batteries for the Starter battery, and sends the choice', async () => {
    van(null)
    await draw('starter')
    expect(screen.getByText('Orion XS input')).toBeTruthy()
    expect(screen.queryByText('WattCycle')).toBeNull()
    expect(screen.getByText('Reading from Orion XS input')).toBeTruthy()

    await fireEvent.press(screen.getByText('SmartShunt aux'))
    expect(mockCommands.setStarterBattery).toHaveBeenCalledWith('if02-aux')
  })

  it('offers only the leisure batteries for the Primary battery', async () => {
    van(null)
    await draw('primary')
    expect(screen.getByText('WattCycle')).toBeTruthy()
    expect(screen.queryByText('Orion XS input')).toBeNull()
  })

  it('says when the chosen starter battery is not there', async () => {
    van('gone')
    await draw('starter')
    expect(screen.getByText('gone is not available, using Orion XS input')).toBeTruthy()
  })
})
