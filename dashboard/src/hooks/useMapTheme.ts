import { parseMapThemeChoice, type MapThemeChoice } from '@renewvan/core/map'
import { useStoredState } from '@/hooks/useStoredState'

const STORAGE_KEY = 'renewvan-dashboard-map-theme'

/**
 * This browser's map theme choice (`@renewvan/core/map`: the choices, their labels and how `auto`
 * resolves). Browser-local with no bus topic, persisted like `usePowerLayout` so it survives a
 * reload or power cycle.
 */
export function useMapTheme(): [MapThemeChoice, (choice: MapThemeChoice) => void] {
  return useStoredState<MapThemeChoice>(STORAGE_KEY, parseMapThemeChoice)
}
