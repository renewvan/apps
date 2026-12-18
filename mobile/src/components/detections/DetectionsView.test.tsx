import { render, screen, waitFor } from '@testing-library/react-native'
import { emptyRenewvanBusState } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { DetectionsScreen, DetectionView } from './DetectionsView'

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
jest.mock('expo-video', () => ({
  useVideoPlayer: (source: unknown) => ({ source }),
  VideoView: ({ player }: { player: { source: unknown } }) => {
    const { Text } = jest.requireActual('react-native')
    return <Text testID="clip">{JSON.stringify(player.source)}</Text>
  },
}))
jest.mock('@/components/native')
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: () => null,
  Defs: () => null,
  LinearGradient: () => null,
  Rect: () => null,
  Stop: () => null,
}))
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }))
jest.mock('@/session/SessionProvider', () => ({
  useSession: () => ({
    connection: {
      target: { kind: 'hub', origin: 'https://hub.test', display: 'hub.test' },
      cookie: 'renewvan_session=abc',
    },
  }),
}))
const mockBus = {
  state: {
    ...emptyRenewvanBusState,
    cameras: {
      ws01: {
        driver: 'camera',
        name: 'Front',
        reachable: true,
        stream_main: 'ws01_main',
        stream_sub: 'ws01_sub',
      },
    },
  },
  demoMode: false,
  status: 'connected',
}
jest.mock('@/bus/RenewvanBusProvider', () => ({ useRenewvanBus: () => mockBus }))

const event = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  camera: 'ws01',
  start_time: 1_700_000_000,
  end_time: 1_700_000_030,
  has_clip: true,
  has_snapshot: true,
  ...extra,
})

function answer(status: number, body: unknown) {
  global.fetch = jest.fn(async () => ({
    ok: status === 200,
    status,
    json: async () => body,
  })) as unknown as typeof fetch
}

const wrap = async (ui: React.ReactElement) => await render(<LiveVanProvider>{ui}</LiveVanProvider>)

describe('Detections', () => {
  it('lists person Detections with their thumbnails, camera names and session', async () => {
    answer(200, [event('a'), event('b')])
    await wrap(<DetectionsScreen />)
    const thumbs = await screen.findAllByTestId('detection-thumbnail')
    expect(thumbs).toHaveLength(2)
    expect(thumbs[0].props.source).toEqual({
      uri: 'https://hub.test/frigate/api/events/a/thumbnail.jpg',
      headers: { Cookie: 'renewvan_session=abc' },
    })
    expect(screen.getAllByText('Front')).toHaveLength(2)
    expect(String((global.fetch as jest.Mock).mock.calls[0][0])).toContain('labels=person')
  })

  it('plays a finished clip muted-to-start with the session', async () => {
    answer(200, event('a'))
    await wrap(<DetectionView id="a" />)
    expect(await screen.findByTestId('detection-snapshot')).toBeTruthy()
    expect(screen.getByTestId('clip').props.children).toContain('/frigate/api/events/a/clip.mp4')
  })

  it('says so while Frigate is still recording', async () => {
    answer(200, event('a', { end_time: null, has_clip: false }))
    await wrap(<DetectionView id="a" />)
    expect(await screen.findByText('Clip still recording.')).toBeTruthy()
    expect(screen.queryByTestId('clip')).toBeNull()
  })

  it('shows the snapshot alone when there is no clip', async () => {
    answer(200, event('a', { has_clip: false }))
    await wrap(<DetectionView id="a" />)
    expect(await screen.findByText('No clip for this Detection.')).toBeTruthy()
  })

  it('offers the list for an unknown id', async () => {
    answer(404, {})
    await wrap(<DetectionView id="nope" />)
    await waitFor(() => expect(screen.getByText('Detection no longer available.')).toBeTruthy())
    expect(screen.getByText('See all Detections')).toBeTruthy()
  })
})
