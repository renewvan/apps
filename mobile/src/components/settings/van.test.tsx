import { fireEvent, render, screen } from '@testing-library/react-native'
import { emptyRenewvanBusState } from '@/types'
import { EMPTY_VAN_DETAILS, type VanDetails } from '@renewvan/core/vanDetails'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { VanView } from './general'

jest.mock('@/components/native')
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))
jest.mock('@/alerts/AlertsProvider', () => ({ useAlerts: () => ({}) }))
jest.mock('@/alerts/notifications', () => ({}))
jest.mock('@/session/SessionProvider', () => ({ useSession: () => ({}) }))
jest.mock('@/preferences/PreferencesProvider', () => ({
  usePreferences: () => ({ pageLayouts: {}, update: () => {} }),
}))
jest.mock('./CardList', () => ({ CardList: () => null }))

const mockSetVanDetail = jest.fn()
jest.mock('@/bus/commands', () => ({ useCommands: () => ({ setVanDetail: mockSetVanDetail }) }))

let mockBus: Record<string, unknown>
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))

async function openVan(vanDetails: VanDetails | null) {
  mockBus = { state: emptyRenewvanBusState, vanDetails, demoMode: false, status: 'connected' }
  mockSetVanDetail.mockClear()
  await render(
    <LiveVanProvider>
      <VanView />
    </LiveVanProvider>,
  )
}

describe('Settings › Profile › Van', () => {
  it('shows the details the hub shares', async () => {
    await openVan({ ...EMPTY_VAN_DETAILS, name: 'Bluey', plate: '1234 ABC' })
    expect(screen.getByLabelText('Name').props.defaultValue).toBe('Bluey')
    expect(screen.getByLabelText('Plate').props.defaultValue).toBe('1234 ABC')
  })

  it('sends a detail trimmed when the owner leaves the field, not per keystroke', async () => {
    await openVan(EMPTY_VAN_DETAILS)
    const brand = screen.getByLabelText('Brand')
    await fireEvent.changeText(brand, '  Fiat ')
    expect(mockSetVanDetail).not.toHaveBeenCalled()

    await fireEvent(brand, 'blur')

    expect(mockSetVanDetail.mock.calls).toEqual([['brand', 'Fiat']])
  })

  it('clears a detail the owner emptied, on return', async () => {
    await openVan({ ...EMPTY_VAN_DETAILS, name: 'Bluey' })
    const name = screen.getByLabelText('Name')
    await fireEvent.changeText(name, '')
    await fireEvent(name, 'submitEditing')
    expect(mockSetVanDetail.mock.calls).toEqual([['name', null]])
  })

  it('sends a custom colour once, when the picker closes with Done', async () => {
    await openVan(EMPTY_VAN_DETAILS)
    await fireEvent.press(screen.getByLabelText('Custom colour'))
    expect(mockSetVanDetail).not.toHaveBeenCalled()

    await fireEvent.press(screen.getByLabelText('Done'))

    expect(mockSetVanDetail.mock.calls).toEqual([['color', '#123abc']])
    expect(screen.queryByLabelText('Done')).toBeNull()
  })

  it('sends nothing when the colour picker is cancelled', async () => {
    await openVan(EMPTY_VAN_DETAILS)
    await fireEvent.press(screen.getByLabelText('Custom colour'))
    await fireEvent.press(screen.getByLabelText('Cancel'))
    expect(mockSetVanDetail).not.toHaveBeenCalled()
  })

  it('marks a colour that is not a preset as the custom one', async () => {
    await openVan({ ...EMPTY_VAN_DETAILS, color: '#123abc' })
    expect(screen.getByLabelText('Custom colour').props.accessibilityState).toEqual({
      checked: true,
    })
  })

  it('sends nothing for a field left unchanged', async () => {
    await openVan({ ...EMPTY_VAN_DETAILS, name: 'Bluey' })
    await fireEvent(screen.getByLabelText('Name'), 'blur')
    expect(mockSetVanDetail).not.toHaveBeenCalled()
  })
})
