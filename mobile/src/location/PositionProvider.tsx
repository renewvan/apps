import * as Location from 'expo-location'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { AppState } from 'react-native'
import type { Position, PositionPermission } from './position'
import { PositionContext } from './usePosition'

/**
 * This phone's position for the whole app: a single permission read and a single location watch,
 * however many screens read it, while the app is in the foreground and allowed. The van's position
 * is the Live van's, never this; the map draws the phone as a dot beside the van. It has no map,
 * navigation or bus-publishing knowledge.
 */
export function PositionProvider({ children }: { children: ReactNode }) {
  const [phone, setPhone] = useState<Position | null>(null)
  const [status, setStatus] = useState<PositionPermission | null>(null)
  const [foreground, setForeground] = useState(AppState.currentState === 'active')

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => {
      setForeground(next === 'active')
    })
    return () => subscription.remove()
  }, [])

  // Reading permission never prompts. Re-read after Settings may have changed it.
  useEffect(() => {
    if (!foreground) return
    let live = true
    Location.getForegroundPermissionsAsync()
      .then((next) => {
        if (live) setStatus({ status: next.status, canAskAgain: next.canAskAgain })
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [foreground])

  const requestPermission = useCallback(async () => {
    const next = await Location.requestForegroundPermissionsAsync()
    setStatus({ status: next.status, canAskAgain: next.canAskAgain })
  }, [])

  const canWatch = foreground && status?.status === 'granted'
  useEffect(() => {
    if (!canWatch) return
    let live = true
    let subscription: Location.LocationSubscription | undefined
    const start = async () => {
      // Do not show a stale phone fix from before a trip to the background.
      setPhone(null)
      try {
        const next = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.Balanced, distanceInterval: 5 },
          ({ coords }) => {
            if (live) {
              setPhone({
                latitude: coords.latitude,
                longitude: coords.longitude,
                accuracy: coords.accuracy,
              })
            }
          },
          () => {
            if (live) setPhone(null)
          },
        )
        if (live) subscription = next
        else next.remove()
      } catch {
        if (live) setPhone(null)
      }
    }
    void start()
    return () => {
      live = false
      subscription?.remove()
    }
  }, [canWatch])

  const usablePhone = canWatch ? phone : null
  const value = useMemo(
    () => ({ phone: usablePhone, status, requestPermission }),
    [usablePhone, status, requestPermission],
  )
  return <PositionContext.Provider value={value}>{children}</PositionContext.Provider>
}
