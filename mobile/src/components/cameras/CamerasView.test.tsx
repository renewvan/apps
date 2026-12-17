import { fireEvent, render, screen } from '@testing-library/react-native'
import { emptyRenewvanBusState } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { CameraLiveView, CamerasView } from './CamerasView'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
jest.mock('react-native-webrtc', () => ({ RTCView: () => null }))
const mockAudio = { enabled: true }
let mockAudioTracks: (typeof mockAudio)[] = []
const mockRtc = jest.fn((_url: string, _headers: unknown) => ({
  toURL: () => 'stream-1',
  getAudioTracks: () => mockAudioTracks,
}))
jest.mock('./cameraRtc', () => ({ useCameraRtc: (url: string, h: unknown) => mockRtc(url, h) }))
jest.mock('@/components/native')
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))

let mockConnection: unknown
jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ connection: mockConnection }),
}))
let mockBus: Record<string, unknown>
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))
const mockCommands = { setCameraPan: jest.fn(), setCameraTilt: jest.fn(), homeCamera: jest.fn() }
jest.mock('@/bus/commands', () => ({ useCommands: () => mockCommands }))

const camera = (reachable: boolean) => ({
  driver: 'camera',
  reachable,
  stream_main: 'ws01_main',
  stream_sub: 'ws01_sub',
})

async function renderWith(connection: unknown, reachable = true) {
  mockConnection = connection
  mockBus = {
    state: { ...emptyRenewvanBusState, cameras: { ws01: camera(reachable) } },
    demoMode: false,
    status: 'connected',
  }
  return render(
    <LiveVanProvider>
      <CamerasView />
    </LiveVanProvider>,
  )
}

const hub = { kind: 'hub', origin: 'https://hub.test', display: 'hub.test' }

describe('CamerasView', () => {
  it("fetches each still from the hub's go2rtc with the session", async () => {
    await renderWith({ target: hub, cookie: 'renewvan_session=abc' })
    const source = screen.getByTestId('camera-still').props.source
    expect(source.uri).toMatch(
      /^https:\/\/hub\.test\/go2rtc\/api\/frame\.jpeg\?src=ws01_sub&t=\d+$/,
    )
    expect(source.headers).toEqual({ Cookie: 'renewvan_session=abc' })
  })

  it('shows a notice in place of the still of a camera that is not reachable', async () => {
    await renderWith({ target: hub, cookie: 'renewvan_session=abc' }, false)
    expect(screen.queryByTestId('camera-still')).toBeNull()
    expect(screen.getByText('Not reachable')).toBeTruthy()
  })

  it('needs a hub sign-in: a direct broker connection has nowhere to play from', async () => {
    await renderWith({ target: { kind: 'broker', url: 'ws://x/mqtt', display: 'x' } })
    expect(screen.getByText("Cameras need a sign-in to the van's hub.")).toBeTruthy()
  })
})

describe('CameraLiveView', () => {
  const gp5 = { pan_deg: 119, tilt_deg: 85, pan_max_deg: 355, tilt_max_deg: 85 }

  async function renderLive(cam: Record<string, unknown>) {
    mockConnection = { target: hub, cookie: 'renewvan_session=abc' }
    mockBus = {
      state: { ...emptyRenewvanBusState, cameras: { gp5: cam } },
      demoMode: false,
      status: 'connected',
    }
    return await render(
      <LiveVanProvider>
        <CameraLiveView id="gp5" />
      </LiveVanProvider>,
    )
  }

  it('moves a pan/tilt camera by one step from the read-back position', async () => {
    await renderLive({ ...camera(true), ...gp5 })
    await fireEvent.press(screen.getByLabelText('Pan right'))
    await fireEvent.press(screen.getByLabelText('Tilt down'))
    await fireEvent.press(screen.getByLabelText('Home'))
    expect(mockCommands.setCameraPan).toHaveBeenCalledWith('gp5', 134)
    expect(mockCommands.setCameraTilt).toHaveBeenCalledWith('gp5', 70)
    expect(mockCommands.homeCamera).toHaveBeenCalledWith('gp5')
    // Already at the top of the tilt range.
    expect(screen.getByLabelText('Tilt up')).toBeDisabled()
  })

  it("plays the main stream over the hub's go2rtc WebSocket with the session", async () => {
    await renderLive(camera(true))
    expect(mockRtc).toHaveBeenLastCalledWith('wss://hub.test/go2rtc/api/ws?src=ws01_main', {
      Cookie: 'renewvan_session=abc',
    })
  })

  it('opens muted and offers sound only for a stream that has it', async () => {
    mockAudioTracks = []
    await renderLive(camera(true))
    expect(screen.queryByLabelText('Unmute gp5')).toBeNull()

    mockAudioTracks = [mockAudio]
    await renderLive(camera(true))
    expect(mockAudio.enabled).toBe(false)
    await fireEvent.press(screen.getByLabelText('Unmute gp5'))
    expect(mockAudio.enabled).toBe(true)
    await fireEvent.press(screen.getByLabelText('Mute gp5'))
    expect(mockAudio.enabled).toBe(false)
  })

  it('shows no pad for a camera that cannot be moved, or is not reachable', async () => {
    await renderLive(camera(true))
    expect(screen.queryByLabelText('Home')).toBeNull()
    await renderLive({ ...camera(false), ...gp5 })
    expect(screen.queryByLabelText('Home')).toBeNull()
  })
})
