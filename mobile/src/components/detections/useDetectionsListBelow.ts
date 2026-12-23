import { useNavigation } from 'expo-router'
import { CommonActions } from 'expo-router/react-navigation'
import { useEffect } from 'react'

/**
 * A Detection opened straight from its notification has Home under it; this slips the Detections
 * list in between, so Back (button, gesture, hardware) lands on the list. Opened from the list: no-op.
 */
export function useDetectionsListBelow(active: boolean): void {
  const navigation = useNavigation()
  useEffect(() => {
    const state = navigation.getState()
    if (!active || !state) return
    const below = state.routes[state.index - 1]
    if ((below?.params as { view?: string } | undefined)?.view === 'detections') return
    const routes = [
      ...state.routes.slice(0, state.index),
      { name: 'settings/[view]', params: { view: 'detections' } },
      ...state.routes.slice(state.index),
    ]
    navigation.dispatch(CommonActions.reset({ ...state, routes, index: state.index + 1 }))
  }, [active, navigation])
}
