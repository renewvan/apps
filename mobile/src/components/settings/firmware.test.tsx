import { render, screen } from '@testing-library/react-native'
import { emptyRenewvanBusState, type HubStatus } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { FirmwareView } from './general'

jest.mock('@/components/native')
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
jest.mock('expo-constants', () => ({ expoConfig: { version: '1.2.3' } }))
jest.mock('expo-updates', () => ({}))
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))
jest.mock('@/alerts/AlertsProvider', () => ({ useAlerts: () => ({}) }))
jest.mock('@/alerts/notifications', () => ({}))
jest.mock('@/session/SessionProvider', () => ({ useSession: () => ({}) }))
jest.mock('@/preferences/PreferencesProvider', () => ({
  usePreferences: () => ({ pageLayouts: {}, update: () => {} }),
}))
jest.mock('./CardList', () => ({ CardList: () => null }))
jest.mock('@/bus/commands', () => ({ useCommands: () => ({}) }))

let mockBus: Record<string, unknown>
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))

async function renderWith(hubStatus: HubStatus | null) {
  mockBus = { state: emptyRenewvanBusState, hubStatus, demoMode: false, status: 'connected' }
  await render(
    <LiveVanProvider>
      <FirmwareView />
    </LiveVanProvider>,
  )
}

describe('FirmwareView', () => {
  it("shows the dashboard the kiosk runs, as the hub stamped it, beside the hub's version", async () => {
    await renderWith({
      ip: null,
      hostname: 'renewvan',
      version: 'v0.4.0',
      dashboardVersion: 'v0.38.0',
    })
    expect(screen.getByText('Hub')).toBeTruthy()
    expect(screen.getByText('v0.4.0')).toBeTruthy()
    expect(screen.getByText('Dashboard')).toBeTruthy()
    expect(screen.getByText('v0.38.0')).toBeTruthy()
  })

  it('reads Unknown for the dashboard until a hub that stamps it has published', async () => {
    await renderWith({ ip: null, hostname: 'renewvan', version: 'v0.4.0' })
    expect(screen.getByText('Dashboard')).toBeTruthy()
    expect(screen.getByText('Unknown')).toBeTruthy()
  })
})
