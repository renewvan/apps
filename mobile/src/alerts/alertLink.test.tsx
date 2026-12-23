import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { router, Stack } from 'expo-router'
import { renderRouter, screen } from 'expo-router/testing-library'
import { act } from 'react'
import { Text } from 'react-native'
import { useLocalSearchParams } from 'expo-router'
import Index from '@/app/index'
import { useDetectionsListBelow } from '@/components/detections/useDetectionsListBelow'

// A tapped alert opens the app at `/alerts`, back lands on Home (hub#311); a Detection at
// `/settings/detection` gets the Detections list under it, then Home. The root layout's providers don't load under Jest, so this checks its
// anchor in the source and runs the same anchor on a stand-in of the route tree.
const anchor = { anchor: '(tabs)' }

const session = { status: 'ready' }
// The link a tapped notification sends to the running app (expo-router listens through expo-linking).
const incoming: { open?: (e: { url: string }) => Promise<void> } = {}
jest.mock('expo-linking', () => ({
  ...jest.requireActual('expo-linking'),
  addEventListener: (_type: string, cb: (e: { url: string }) => Promise<void>) => {
    incoming.open = cb
    return { remove() {} }
  },
}))
jest.mock('@/session/SessionProvider', () => ({ useSession: () => session }))

const routes = {
  _layout: { default: () => <Stack />, unstable_settings: anchor },
  '(tabs)/_layout': { default: () => <Stack />, unstable_settings: { anchor: 'home' } },
  '(tabs)/home': () => <Text>Home</Text>,
  alerts: () => <Text>Alerts</Text>,
  'settings/[view]': SettingsView,
}

// Stand-in for the real Settings screen: its name, and the same hook.
function SettingsView() {
  const { view } = useLocalSearchParams<{ view: string }>()
  useDetectionsListBelow(view === 'detection')
  return <Text>{view}</Text>
}

// Back from a link: a Detection goes to the list first, then everything lands on Home.
function backToHome(url: string) {
  if (url.includes('/detection?')) {
    act(() => router.back())
    expect(screen.getByText('detections')).toBeTruthy()
  }
  expect(router.canGoBack()).toBe(true)
  act(() => router.back())
  expect(router.canGoBack()).toBe(false)
  expect(screen.getByText('Home')).toBeTruthy()
}

// The real root's shape: the real index, the tabs guarded by the sign-in.
function app(signedIn: boolean) {
  session.status = signedIn ? 'ready' : 'signed-out'
  return {
    _layout: {
      default: () => (
        <Stack>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
        </Stack>
      ),
      unstable_settings: anchor,
    },
    index: { default: Index },
    '(tabs)/_layout': routes['(tabs)/_layout'],
    '(tabs)/home': routes['(tabs)/home'],
    'sign-in': () => <Text>Sign in</Text>,
  }
}

describe('opening the app normally', () => {
  it.each([
    [true, 'Home'],
    [false, 'Sign in'],
  ])('signed in %s lands on %s with nothing to go back to', async (signedIn, text) => {
    await renderRouter(app(signedIn), { initialUrl: '/' })
    expect(screen.getByText(text)).toBeTruthy()
    expect(router.canGoBack()).toBe(false)
  })
})

describe('an alert link into the app', () => {
  it('is anchored on the tabs by the root layout', () => {
    const layout = readFileSync(join(__dirname, '../app/_layout.tsx'), 'utf8')
    expect(layout).toContain(`export const unstable_settings = { anchor: '(tabs)' }`)
  })

  it.each(['/alerts', '/settings/detection?id=1'])('opens %s with Home underneath', async (url) => {
    await renderRouter(routes, { initialUrl: url })
    backToHome(url)
  })

  it('adds no second list under a Detection opened from the list', async () => {
    await renderRouter(routes, { initialUrl: '/settings/detections' })
    act(() => router.push('/settings/detection?id=1'))
    backToHome('/settings/detection?id=1')
  })
})

describe('an alert link while the app is open', () => {
  it.each(['/alerts', '/settings/detection?id=1'])('opens %s over Home', async (path) => {
    await renderRouter(
      { ...app(true), alerts: routes.alerts, 'settings/[view]': routes['settings/[view]'] },
      { initialUrl: '/' },
    )
    expect(router.canGoBack()).toBe(false)
    await act(() => incoming.open?.({ url: path }))
    backToHome(path)
  })
})
