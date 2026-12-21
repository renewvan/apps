import * as Notifications from 'expo-notifications'
import { router, type Href } from 'expo-router'
import { useEffect } from 'react'
import { Platform } from 'react-native'
import type { AlertEntry } from './alertLog'

// An alert as a system notification: the phone's counterpart of the dashboard's alert toast.
// These are local notifications, posted by the app while it is running and connected to the van.
// The alerts the hub pushes are posted by the native service instead (`alertStream.ts`, README › Alerts).

const CHANNEL = 'alerts'

// Show an alert even while the app is in front, as the dashboard does with its toast.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
})

// Android 13+ only shows its permission prompt once a channel exists.
let channel: Promise<unknown> | undefined
function ensureChannel() {
  channel ??=
    Platform.OS === 'android'
      ? Notifications.setNotificationChannelAsync(CHANNEL, {
          name: 'Alerts',
          importance: Notifications.AndroidImportance.HIGH,
        })
      : Promise.resolve()
  return channel
}

/** Whether the phone lets the app post notifications, asking once if it still may. */
export async function ensureNotificationPermission(): Promise<boolean> {
  await ensureChannel()
  const current = await Notifications.getPermissionsAsync()
  if (current.granted) return true
  if (!current.canAskAgain) return false
  return (await Notifications.requestPermissionsAsync()).granted
}

/** Posts one alert; the entry id is the notification's, so `dismissAlert` can take it back down. */
export async function notifyAlert(entry: AlertEntry): Promise<void> {
  if (!(await ensureNotificationPermission())) return
  await Notifications.scheduleNotificationAsync({
    identifier: entry.id,
    content: { title: entry.title, body: entry.description, data: { url: '/alerts' } },
    trigger: { channelId: CHANNEL },
  })
}

/** Takes a resolved alert's notification out of the tray. */
export function dismissAlert(entry: AlertEntry): Promise<void> {
  return Notifications.dismissNotificationAsync(entry.id)
}

/** Opens a tapped notification at its own link, then forgets it. */
function openTapped(response: Notifications.NotificationResponse | null): void {
  if (response?.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return
  // The native side keeps the last tap for the whole process: left there, every remount of the
  // app (closed with back, opened again from a Detection) would open it again.
  Notifications.clearLastNotificationResponse()
  const url = response.notification.request.content.data?.url
  router.push(typeof url === 'string' ? (url as Href) : '/alerts')
}

/** Tapping a notification, also the one that launched the app, opens its link, once. */
export function useOpenAlertsOnTap(): void {
  useEffect(() => {
    openTapped(Notifications.getLastNotificationResponse())
    const sub = Notifications.addNotificationResponseReceivedListener(openTapped)
    return () => sub.remove()
  }, [])
}
