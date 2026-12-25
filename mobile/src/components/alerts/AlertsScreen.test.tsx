import { act, fireEvent, render, screen } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import type { AlertEntry } from '@/alerts/alertLog'
import { confirm } from '@/components/native'
import { deleteDetection } from '@/components/detections/detectionActions'
import { AlertsScreen, alertsItems } from './AlertsScreen'

// The app bar as plain views: its title and right side, so the header buttons can be pressed.
jest.mock('expo-router', () => {
  const { Text, View } = jest.requireActual('react-native')
  return {
    useFocusEffect: () => {},
    Stack: {
      Screen: ({ options }: { options: { title: string; headerRight?: () => ReactNode } }) => (
        <View>
          <Text testID="title">{options.title}</Text>
          {options.headerRight?.()}
        </View>
      ),
    },
  }
})
jest.mock('expo-router/react-navigation', () => ({ useHeaderHeight: () => 0 }))
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
jest.mock('@/components/native')
jest.mock('@/components/AppHeader', () => {
  const { Pressable, Text } = jest.requireActual('react-native')
  return {
    HeaderTextButton: ({ label, onPress }: { label: string; onPress: () => void }) => (
      <Pressable accessibilityRole="button" onPress={onPress}>
        <Text>{label}</Text>
      </Pressable>
    ),
  }
})
jest.mock('lucide-react-native', () => new Proxy({ __esModule: true }, { get: () => () => null }))
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: () => null,
  Defs: () => null,
  LinearGradient: () => null,
  Rect: () => null,
  Stop: () => null,
}))
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }))
jest.mock('uniwind', () => ({ useUniwind: () => ({ theme: 'light' }) }))
jest.mock('react-native-gesture-handler/ReanimatedSwipeable', () => {
  const { View } = jest.requireActual('react-native')
  return {
    __esModule: true,
    default: ({ children }: { children: ReactNode }) => <View>{children}</View>,
  }
})

const entry = (id: string, createdAt: number, resolved = false): AlertEntry => ({
  id,
  key: `tank:${id}`,
  type: 'warning',
  title: `Alert ${id}`,
  description: 'Level requires attention.',
  createdAt,
  ...(resolved ? { resolvedAt: createdAt + 1 } : {}),
})
const detection = (id: string, startS: number) => ({
  id,
  camera: 'ws01',
  start: startS,
  end: startS + 30,
  hasClip: true,
  hasSnapshot: true,
})

const mockAlerts = { entries: [] as AlertEntry[], remove: jest.fn(), markDetectionsSeen: jest.fn() }
jest.mock('@/alerts/AlertsProvider', () => ({ useAlerts: () => mockAlerts }))
jest.mock('@/bus/LiveVanProvider', () => ({ useLiveVan: () => ({ cameras: [] }) }))
jest.mock('@/components/cameras/useHubMedia', () => ({
  useHubMedia: () => ({ origin: 'https://hub.test', headers: {} }),
}))
let mockFrigate = true
const mockDetections = {
  events: [] as ReturnType<typeof detection>[],
  loading: false,
  error: false,
  more: false,
  loadMore: jest.fn(),
  remove: jest.fn(),
}
jest.mock('@/components/detections/useDetections', () => ({
  useFrigateAvailable: () => mockFrigate,
  useDetections: () => mockDetections,
}))
jest.mock('@/components/detections/DetectionsView', () => {
  const { Text } = jest.requireActual('react-native')
  return {
    useCameraName: () => (id: string) => `Camera ${id}`,
    DetectionRow: ({ event }: { event: { id: string } }) => <Text>Detection {event.id}</Text>,
  }
})
jest.mock('@/components/detections/detectionActions', () => ({
  deleteDetection: jest.fn(async () => undefined),
}))

beforeEach(() => {
  jest.clearAllMocks()
  mockFrigate = true
  mockAlerts.entries = [entry('old', 1_000_000), entry('new', 3_000_000, true)]
  mockDetections.events = [detection('d1', 2_000)]
  mockDetections.more = false
})

describe('alertsItems', () => {
  it('lists alerts and Detections together, newest first', () => {
    expect(alertsItems(mockAlerts.entries, mockDetections).map((i) => i.key)).toEqual([
      'a:new',
      'd:d1',
      'a:old',
    ])
  })

  it('holds back an alert older than every Detection loaded while more are to come', () => {
    const paging = { ...mockDetections, more: true }
    expect(alertsItems(mockAlerts.entries, paging).map((i) => i.key)).toEqual(['a:new', 'd:d1'])
  })

  it('is the alerts alone without Frigate', () => {
    expect(alertsItems(mockAlerts.entries, null).map((i) => i.key)).toEqual(['a:new', 'a:old'])
  })
})

describe('AlertsScreen', () => {
  const select = async () => act(async () => fireEvent.press(screen.getByText('Select')))
  const pick = async (label: string) =>
    act(async () => fireEvent.press(screen.getByRole('checkbox', { name: label })))

  it('shows one list, and no Detections without Frigate', async () => {
    await render(<AlertsScreen />)
    expect(screen.getByText('Detection d1')).toBeTruthy()
    mockFrigate = false
    await render(<AlertsScreen />)
    expect(screen.queryByText('Detection d1')).toBeNull()
    expect(screen.getByText('Alert old')).toBeTruthy()
  })

  it('deletes selected alerts at once, without asking', async () => {
    await render(<AlertsScreen />)
    await select()
    await pick('Alert old')
    await pick('Alert new')
    expect(screen.getByTestId('title').props.children).toBe('2 selected')
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Delete (2)' })))
    expect(confirm).not.toHaveBeenCalled()
    expect(mockAlerts.remove.mock.calls).toEqual([['new'], ['old']])
    expect(screen.getByText('Select')).toBeTruthy()
  })

  it('asks once before deleting selected Detections from the hub', async () => {
    await render(<AlertsScreen />)
    await select()
    await act(async () => fireEvent.press(screen.getByText('Select all')))
    await act(async () => fireEvent.press(screen.getByRole('button', { name: 'Delete (3)' })))
    expect(deleteDetection).not.toHaveBeenCalled()
    const options = (confirm as jest.Mock).mock.calls.at(-1)[0]
    expect(options.title).toBe('Delete this Detection from the hub?')
    await act(async () => options.onConfirm())
    expect(deleteDetection).toHaveBeenCalledWith('https://hub.test', 'd1')
    expect(mockDetections.remove).toHaveBeenCalledWith('d1')
    expect(mockAlerts.remove).toHaveBeenCalledTimes(2)
  })

  it('leaves Select with Cancel, deleting nothing', async () => {
    await render(<AlertsScreen />)
    await select()
    await pick('Camera ws01')
    await act(async () => fireEvent.press(screen.getByText('Cancel')))
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.getByTestId('title').props.children).toBe('Alerts')
  })
})
