import { Stack } from 'expo-router'
import { renderRouter, screen } from 'expo-router/testing-library'
import { act } from 'react'
import { Text } from 'react-native'
import { useOpenAlertsOnTap } from './notifications'

// A tap is opened once, at the link it carries: a tap from earlier in the process must not push
// Alerts over a Detection link the app was opened at.
const tap = (url: string, id = url) => ({
  actionIdentifier: 'expo.modules.notifications.actions.DEFAULT',
  notification: { request: { identifier: id, content: { data: { url } } } },
})
let mockLast: ReturnType<typeof tap> | null = null
let mockListener: ((r: ReturnType<typeof tap>) => void) | undefined
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  setNotificationHandler: () => {},
  getLastNotificationResponse: () => mockLast,
  clearLastNotificationResponse: () => {
    mockLast = null
  },
  addNotificationResponseReceivedListener: (cb: typeof mockListener) => {
    mockListener = cb
    return { remove() {} }
  },
}))

function Root() {
  useOpenAlertsOnTap()
  return <Stack />
}
const routes = {
  _layout: { default: Root },
  index: () => <Text>Home</Text>,
  alerts: () => <Text>Alerts</Text>,
  'settings/[view]': () => <Text>Detection</Text>,
}

it('opens the tap that launched the app, once', async () => {
  mockLast = tap('/alerts')
  await renderRouter(routes, { initialUrl: '/' })
  expect(screen.getByText('Alerts')).toBeTruthy()
  expect(mockLast).toBeNull()
})

it('does not reopen an old tap over a Detection link', async () => {
  mockLast = tap('/alerts')
  await renderRouter(routes, { initialUrl: '/' })
  // The app is closed and opened again from a Detection notification, in the same process.
  await renderRouter(routes, { initialUrl: '/settings/detection?id=1' })
  expect(screen.queryByText('Alerts')).toBeNull()
  expect(screen.getByText('Detection')).toBeTruthy()
})

it('opens a tap while running at its own link', async () => {
  mockLast = null
  await renderRouter(routes, { initialUrl: '/' })
  act(() => mockListener?.(tap('/settings/detection?id=2')))
  expect(screen.getByText('Detection')).toBeTruthy()
})
