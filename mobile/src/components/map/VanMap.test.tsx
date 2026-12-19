import { act, render } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { VanMap } from './VanMap'

// The native map, reduced to what the test drives: the style-loaded event and the camera's moves.
const mockEaseTo = jest.fn()
let mockStyleLoaded: (() => void) | undefined
jest.mock('@maplibre/maplibre-react-native', () => {
  const { forwardRef, useImperativeHandle } = jest.requireActual('react')
  return {
    Map: ({
      children,
      onDidFinishLoadingStyle,
    }: {
      children: ReactNode
      onDidFinishLoadingStyle: () => void
    }) => {
      mockStyleLoaded = onDidFinishLoadingStyle
      return children
    },
    Camera: forwardRef((_props: unknown, ref: unknown) => {
      useImperativeHandle(ref, () => ({ easeTo: mockEaseTo }))
      return null
    }),
    Marker: () => null,
    GeoJSONSource: () => null,
    Layer: () => null,
  }
})
jest.mock('heroui-native', () => {
  const Null = () => null
  return {
    Button: Null,
    Dialog: Object.assign(Null, {
      Portal: Null,
      Overlay: Null,
      Content: Null,
      Title: Null,
      Description: Null,
    }),
  }
})
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: () => null,
  Circle: () => null,
  Path: () => null,
}))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'dark' }) }))
jest.mock('@/components/settings/kit', () => ({ useOverlayTop: () => 0 }))
jest.mock('@/session/SessionProvider', () => ({ useSession: () => ({ connection: undefined }) }))
jest.mock('@/preferences/PreferencesProvider', () => ({
  usePreferences: () => ({ mapTheme: 'dark' }),
}))
jest.mock('@/location/usePosition', () => ({
  usePosition: () => ({ phone: null, status: null, requestPermission: jest.fn() }),
}))
jest.mock('./useVanPositionCache', () => ({ useVanPositionCache: () => null }))
jest.mock('./usePmtilesCentre', () => ({ usePmtilesCentre: () => null }))
jest.mock('./useLocationName', () => ({ useLocationName: () => null }))
let mockGps: unknown
jest.mock('@/bus/LiveVanProvider', () => ({
  useLiveVan: () => ({ gps: mockGps, tilt: { record: undefined }, vanDetails: { color: '' } }),
}))

const VAN = { latitude: 48.0123, longitude: 7.8211 }
const liveFix = () => ({
  driverOffline: false,
  record: {
    fix_quality: 'gps',
    satellites_in_use: 12,
    ...VAN,
    fix_time: new Date().toISOString(),
  },
})

beforeEach(() => {
  mockEaseTo.mockClear()
  mockStyleLoaded = undefined
  mockGps = undefined
})

describe('VanMap opening', () => {
  it('centres on a van that arrives before the style has loaded, once it loads', async () => {
    // Opens with no van yet (the bus has not delivered), so on the default centre.
    const { rerender } = await render(<VanMap variant="card" />)
    mockGps = liveFix()
    await rerender(<VanMap variant="card" />)
    // The native camera drops moves before the style loads: none may be spent yet.
    expect(mockEaseTo).not.toHaveBeenCalled()

    await act(() => mockStyleLoaded?.())

    expect(mockEaseTo).toHaveBeenCalledTimes(1)
    expect(mockEaseTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [VAN.longitude, VAN.latitude] }),
    )
  })

  it('centres on a van that arrives after the style has loaded', async () => {
    const { rerender } = await render(<VanMap variant="card" />)
    await act(() => mockStyleLoaded?.())
    mockGps = liveFix()
    await rerender(<VanMap variant="card" />)

    expect(mockEaseTo).toHaveBeenCalledTimes(1)
    expect(mockEaseTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [VAN.longitude, VAN.latitude] }),
    )
  })
})
