import { render, screen } from '@testing-library/react-native'
import { emptyRenewvanBusState } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { CamerasView } from './CamerasView'

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
jest.mock('expo-video', () => ({ useVideoPlayer: jest.fn(), VideoView: () => null }))
jest.mock('@/components/native')
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))

let mockConnection: unknown
jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({ connection: mockConnection }),
}))
let mockBus: Record<string, unknown>
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))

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

const hub = { kind: 'hub', origin: 'https://192.168.10.2', display: '192.168.10.2' }

describe('CamerasView', () => {
  it("fetches each still from the hub's go2rtc with the session", async () => {
    await renderWith({ target: hub, cookie: 'renewvan_session=abc' })
    const source = screen.getByTestId('camera-still').props.source
    expect(source.uri).toMatch(
      /^https:\/\/192\.168\.10\.2\/go2rtc\/api\/frame\.jpeg\?src=ws01_sub&t=\d+$/,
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
