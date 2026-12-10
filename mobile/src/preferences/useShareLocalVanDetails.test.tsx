import { renderHook } from '@testing-library/react-native'
import { EMPTY_VAN_DETAILS, type VanDetails } from '@renewvan/core/vanDetails'
import { useShareLocalVanDetails } from './useShareLocalVanDetails'

const mockSetVanDetail = jest.fn()
const mockUpdate = jest.fn()
let mockKept: VanDetails
let mockShared: VanDetails | null

jest.mock('@/bus/commands', () => ({ useCommands: () => ({ setVanDetail: mockSetVanDetail }) }))
jest.mock('@/bus/RenewvanBusProvider', () => ({
  useRenewvanBus: () => ({ vanDetails: mockShared }),
}))
jest.mock('./PreferencesProvider', () => ({
  usePreferences: () => ({ van: mockKept, update: mockUpdate }),
}))

beforeEach(() => {
  mockSetVanDetail.mockClear()
  mockUpdate.mockClear()
})

describe('useShareLocalVanDetails', () => {
  it("sends this phone's details to a hub that has none, then empties its copy", async () => {
    mockKept = { ...EMPTY_VAN_DETAILS, name: 'Bluey', color: '#ef4444' }
    mockShared = EMPTY_VAN_DETAILS
    await renderHook(() => useShareLocalVanDetails())
    expect(mockSetVanDetail.mock.calls).toEqual([
      ['name', 'Bluey'],
      ['color', '#ef4444'],
    ])
    expect(mockUpdate).toHaveBeenCalledWith({ van: EMPTY_VAN_DETAILS })
  })

  it('waits for the hub: nothing is sent or emptied while its details are unknown', async () => {
    mockKept = { ...EMPTY_VAN_DETAILS, name: 'Bluey' }
    mockShared = null
    await renderHook(() => useShareLocalVanDetails())
    expect(mockSetVanDetail).not.toHaveBeenCalled()
    expect(mockUpdate).not.toHaveBeenCalled()
  })

  it('sends nothing when the hub has details already, and still empties its copy', async () => {
    mockKept = { ...EMPTY_VAN_DETAILS, name: 'Old name' }
    mockShared = { ...EMPTY_VAN_DETAILS, name: 'Bluey' }
    await renderHook(() => useShareLocalVanDetails())
    expect(mockSetVanDetail).not.toHaveBeenCalled()
    expect(mockUpdate).toHaveBeenCalledWith({ van: EMPTY_VAN_DETAILS })
  })

  it('does nothing on a phone that kept nothing', async () => {
    mockKept = EMPTY_VAN_DETAILS
    mockShared = EMPTY_VAN_DETAILS
    await renderHook(() => useShareLocalVanDetails())
    expect(mockSetVanDetail).not.toHaveBeenCalled()
    expect(mockUpdate).not.toHaveBeenCalled()
  })
})
