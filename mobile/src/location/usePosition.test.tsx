import { act, renderHook, waitFor } from '@testing-library/react-native'
import * as Location from 'expo-location'
import type { ReactNode } from 'react'
import { AppState } from 'react-native'
import { PositionProvider } from './PositionProvider'
import { usePosition } from './usePosition'

jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(),
  requestForegroundPermissionsAsync: jest.fn(),
  watchPositionAsync: jest.fn(),
}))

const location = jest.mocked(Location)
const remove = jest.fn()
const wrapper = ({ children }: { children: ReactNode }) => (
  <PositionProvider>{children}</PositionProvider>
)

const setAppState = (value: string) =>
  Object.defineProperty(AppState, 'currentState', { value, configurable: true })

beforeEach(() => {
  jest.clearAllMocks()
  setAppState('active')
  location.getForegroundPermissionsAsync.mockResolvedValue({
    status: 'granted',
    canAskAgain: true,
  } as Location.LocationPermissionResponse)
  location.watchPositionAsync.mockResolvedValue({ remove })
})

describe('usePosition', () => {
  it('never prompts on mount', async () => {
    location.getForegroundPermissionsAsync.mockResolvedValue({
      status: 'undetermined',
      canAskAgain: true,
    } as Location.LocationPermissionResponse)
    const { result } = await renderHook(() => usePosition(), { wrapper })
    await waitFor(() => expect(result.current.status?.status).toBe('undetermined'))
    expect(location.requestForegroundPermissionsAsync).not.toHaveBeenCalled()
    expect(location.watchPositionAsync).not.toHaveBeenCalled()
  })

  it("watches the phone while allowed, whatever the van's GPS says: it is a dot beside the van", async () => {
    const { result } = await renderHook(() => usePosition(), { wrapper })
    await waitFor(() => expect(location.watchPositionAsync).toHaveBeenCalledTimes(1))
    const [, onPosition] = location.watchPositionAsync.mock.calls[0]
    await act(async () =>
      onPosition({ coords: { latitude: 48.1, longitude: 7.9, accuracy: 12 } } as never),
    )
    expect(result.current.phone).toEqual({ latitude: 48.1, longitude: 7.9, accuracy: 12 })
  })

  it('shares one watch between callers', async () => {
    await renderHook(() => [usePosition(), usePosition()], { wrapper })
    await waitFor(() => expect(location.watchPositionAsync).toHaveBeenCalledTimes(1))
  })

  it('neither reads permission nor watches in the background', async () => {
    setAppState('background')
    await renderHook(() => usePosition(), { wrapper })
    await act(async () => {})
    expect(location.getForegroundPermissionsAsync).not.toHaveBeenCalled()
    expect(location.watchPositionAsync).not.toHaveBeenCalled()
  })
})
