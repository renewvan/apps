import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native'
import { emptyRenewvanBusState } from '@/types'
import { LiveVanProvider } from '@/bus/LiveVanProvider'
import { DetectionsScreen, DetectionView } from './DetectionsView'
import { deleteDetection, saveDetectionClip } from './detectionActions'

jest.mock('expo-router', () => ({ router: { push: jest.fn() }, Stack: { Screen: () => null } }))
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
const mockSeekBy = jest.fn()
jest.mock('expo-video', () => ({
  useVideoPlayer: (source: unknown) => ({ source, seekBy: mockSeekBy }),
  VideoView: ({ player }: { player: { source: unknown } }) => {
    const { Text } = jest.requireActual('react-native')
    return <Text testID="clip">{JSON.stringify(player.source)}</Text>
  },
}))
jest.mock('@/components/native')
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: ({
      children,
      renderRightActions,
    }: {
      children: React.ReactNode
      renderRightActions: () => React.ReactNode
    }) => (
      <View>
        {children}
        {renderRightActions()}
      </View>
    ),
  }
})
// The double tap's handler, kept so a test can fire it at a point.
let mockDoubleTap: (e: { x: number }) => void = () => {}
jest.mock('react-native-gesture-handler', () => {
  const tap = {
    numberOfTaps: () => tap,
    runOnJS: () => tap,
    onStart: (fn: typeof mockDoubleTap) => ((mockDoubleTap = fn), tap),
  }
  return {
    Gesture: { Tap: () => tap },
    GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  }
})
jest.mock('./ImageViewer', () => ({
  ImageViewer: ({ visible }: { visible: boolean }) => {
    const { Text } = jest.requireActual('react-native')
    return visible ? <Text>viewer open</Text> : null
  },
}))
jest.mock('./detectionActions', () => ({
  deleteDetection: jest.fn(async () => undefined),
  saveDetectionClip: jest.fn(async () => 'saved'),
}))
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

  it('plays a finished clip as seekable HLS with the session', async () => {
    answer(200, event('a'))
    await wrap(<DetectionView id="a" />)
    expect(await screen.findByTestId('detection-snapshot')).toBeTruthy()
    const source = JSON.parse(screen.getByTestId('clip').props.children)
    expect(source.uri).toBe(
      'https://hub.test/frigate/vod/ws01/start/1699999990/end/1700000030/master.m3u8',
    )
    expect(source.headers).toEqual({ Cookie: 'renewvan_session=abc' })
  })

  it('jumps 10 s back or forward on a double tap left or right of the middle', async () => {
    answer(200, event('a'))
    await wrap(<DetectionView id="a" />)
    const clip = await screen.findByTestId('clip')
    await fireEvent(clip.parent!, 'layout', { nativeEvent: { layout: { width: 300 } } })
    mockDoubleTap({ x: 50 })
    mockDoubleTap({ x: 250 })
    expect(mockSeekBy.mock.calls).toEqual([[-10], [10]])
  })

  it('opens the snapshot full screen on a tap', async () => {
    answer(200, event('a'))
    await wrap(<DetectionView id="a" />)
    expect(screen.queryByText('viewer open')).toBeNull()
    await fireEvent.press(await screen.findByLabelText('Enlarge snapshot'))
    expect(screen.getByText('viewer open')).toBeTruthy()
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

  it('waits for a Detection Frigate is still saving, then shows it', async () => {
    jest.useFakeTimers()
    const id = `${Date.now() / 1000 - 5}-abc`
    answer(404, {})
    await wrap(<DetectionView id={id} />)
    expect(await screen.findByText('Still being saved…')).toBeTruthy()
    answer(200, event(id))
    await act(() => jest.advanceTimersByTimeAsync(3000))
    expect(await screen.findByTestId('detection-snapshot')).toBeTruthy()
    jest.useRealTimers()
  })

  it('offers the list for an unknown id', async () => {
    answer(404, {})
    await wrap(<DetectionView id="nope" />)
    await waitFor(() => expect(screen.getByText('Detection no longer available.')).toBeTruthy())
    expect(screen.getByText('See all Detections')).toBeTruthy()
  })

  it('downloads the clip of a finished Detection, and not one still recording', async () => {
    answer(200, [event('a'), event('b', { end_time: null, has_clip: false })])
    await wrap(<DetectionsScreen />)
    const buttons = await screen.findAllByLabelText('Download clip')
    await fireEvent.press(buttons[0])
    await waitFor(() =>
      expect(saveDetectionClip).toHaveBeenCalledWith('https://hub.test', expect.any(Object), 'a'),
    )
    await fireEvent.press(buttons[1])
    expect(saveDetectionClip).toHaveBeenCalledTimes(1)
  })

  it('deletes a Detection from the Delete its slide shows, and drops it from the list', async () => {
    answer(200, [event('a'), event('b')])
    await wrap(<DetectionsScreen />)
    const buttons = await screen.findAllByLabelText('Delete Detection')
    await act(async () => fireEvent.press(buttons[0]))
    await waitFor(() => expect(screen.getAllByTestId('detection-thumbnail')).toHaveLength(1))
    expect(deleteDetection).toHaveBeenCalledWith('https://hub.test', 'a')
  })
})
