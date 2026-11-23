import { act, render, screen } from '@testing-library/react-native'
import { Fragment, type ReactNode } from 'react'
import StartTab from '@/app/(tabs)/home'
import { FakeClient } from '@/bus/fakeMqtt'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { RenewvanBusProvider } from '@/bus/RenewvanBusProvider'
import { DEFAULT_PREFERENCES, homeLayoutOf } from '@/preferences/preferences'
import { TiltContent } from './LevelsContent'

// A dead tilt Driver leaves its last `ok` and angles retained: Home's Tilt widget and Levels' Tilt
// page read the Live van, so they show no reading instead of a frozen level.

let mockClient: FakeClient
jest.mock('mqtt', () => ({
  __esModule: true,
  default: { connect: () => mockClient },
}))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => name }))
// HeroUI Native (no control on these cards) ships ES modules Jest does not transform.
jest.mock('heroui-native', () => new Proxy({}, { get: () => () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }), Uniwind: {} }))
jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  useFocusEffect: () => {},
  useIsFocused: () => true,
  router: { push: jest.fn() },
}))
// Home with the Tilt widget alone, its cards plain (the sortable list and the map are native).
jest.mock('@/preferences/PreferencesProvider', () => ({
  usePreferences: () => ({ ...mockPreferences, update: () => {} }),
}))
const mockPreferences = { ...DEFAULT_PREFERENCES, homeLayout: homeLayoutOf(['tilt']) }
jest.mock('@/components/Screen', () => ({
  Screen: ({ children }: { children: ReactNode }) => children,
}))
jest.mock('@/components/editing/EditableCards', () => ({
  useEditMode: () => ({ editing: false, header: {} }),
  EditableCards: mockEditableCards,
}))
function mockEditableCards(props: {
  ids: readonly string[]
  renderCard: (id: string) => ReactNode
}) {
  return props.ids.map((id) => <Fragment key={id}>{props.renderCard(id)}</Fragment>)
}
jest.mock('@/components/map/VanMap', () => ({ VanMap: () => null }))
// Signed in to a broker, not a hub: no solar history to fetch.
jest.mock('@/session/SessionProvider', () => ({ useSession: () => ({ connection: null }) }))

const tiltInfo = JSON.stringify({
  driver: 'tilt',
  product: 'GY-521 tilt sensor',
  source: 'test',
  version: '1',
  publishes: ['tilt'],
})

/** The tilt Driver offline, its last angles still retained with `status: ok`. */
async function deadTilt() {
  await act(() => mockClient.connect())
  await act(() => {
    mockClient.message('renewvan/tilt/info', tiltInfo)
    mockClient.message('renewvan/tilt/health', 'offline')
    mockClient.message('renewvan/tilt/van/pitch_deg', '4')
    mockClient.message('renewvan/tilt/van/roll_deg', '1')
    mockClient.message('renewvan/tilt/van/status', '"ok"')
    jest.advanceTimersByTime(3000)
  })
}

function renderWithBus(ui: ReactNode) {
  return render(
    <RenewvanBusProvider config={{ url: 'ws://van.local/mqtt' }}>
      <LiveVanProvider>{ui}</LiveVanProvider>
    </RenewvanBusProvider>,
  )
}

beforeEach(() => {
  jest.useFakeTimers()
  mockClient = new FakeClient()
})

afterEach(() => {
  jest.useRealTimers()
})

it("shows Home's Tilt widget with no reading while the tilt Driver is offline", async () => {
  await renderWithBus(<StartTab />)
  await deadTilt()
  expect(screen.getByLabelText('Pitch: no reading')).toBeTruthy()
  expect(screen.getByLabelText('Roll: no reading')).toBeTruthy()
})

it("shows Levels' Tilt page with no reading while the tilt Driver is offline", async () => {
  await renderWithBus(<TiltContent />)
  await deadTilt()
  expect(screen.getByLabelText('Pitch: no reading')).toBeTruthy()
  expect(screen.getByLabelText('Roll: no reading')).toBeTruthy()
})
