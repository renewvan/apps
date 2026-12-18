import { fireEvent, render, screen } from '@testing-library/react-native'
import { router } from 'expo-router'
import { emptyRenewvanBusState } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { CameraDeviceView, DriverView } from './devices'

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
jest.mock('@/bus/commands', () => ({ useCommands: () => ({}) }))

let mockBus: Record<string, unknown>
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))

const camera = { driver: 'camera', stream_main: 'gp5_main', stream_sub: 'gp5_sub' }
const state = {
  ...emptyRenewvanBusState,
  drivers: {
    camera: {
      health: 'online' as const,
      info: { driver: 'camera', product: 'Camera driver', publishes: ['camera'], version: 'v1' },
    },
  },
  cameras: {
    gp5: {
      ...camera,
      name: 'Front camera',
      reachable: true,
      ip: '192.0.2.20',
      model: 'GP5',
      stream_main_format: { video: 'H264', width: 1920, height: 1080, fps: 20, audio: 'PCMA' },
      pan_deg: 119,
      tilt_deg: 29,
      pan_max_deg: 355,
      tilt_max_deg: 85,
    },
    ws01: { ...camera, stream_main: 'ws01_main', stream_sub: 'ws01_sub', reachable: false },
  },
}

async function show(ui: React.ReactElement) {
  mockBus = { state, vanDetails: null, demoMode: false, status: 'connected', settled: true }
  jest.mocked(router.push).mockClear()
  await render(<LiveVanProvider>{ui}</LiveVanProvider>)
}

describe('Settings › Devices › Camera', () => {
  it('lists one row per camera under Publishes, each opening its page', async () => {
    await show(<DriverView id="camera" />)
    expect(screen.getByText('Front camera')).toBeTruthy()
    await fireEvent.press(screen.getByText('ws01'))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/[view]',
      params: { view: 'camera-device', id: 'ws01' },
    })
  })

  it("shows the camera's details and opens its live view", async () => {
    await show(<CameraDeviceView id="gp5" />)
    expect(screen.getByText('Reachable')).toBeTruthy()
    expect(screen.getByText('192.0.2.20')).toBeTruthy()
    expect(screen.getByText('1080p · 20 fps · H.264 · G.711 audio')).toBeTruthy()
    expect(screen.getByText('Pan 119° of 355° · Tilt 29° of 85°')).toBeTruthy()
    expect(screen.queryByText('Person detection')).toBeNull()
    await fireEvent.press(screen.getByText('Live view'))
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/settings/[view]',
      params: { view: 'camera', id: 'gp5' },
    })
  })

  it('shows — for the streams of an unreachable camera', async () => {
    await show(<CameraDeviceView id="ws01" />)
    expect(screen.getByText('Not reachable')).toBeTruthy()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)
  })
})
