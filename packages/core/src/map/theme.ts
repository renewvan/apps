import type { MapTheme } from './mapStyle'

/**
 * Which look a device's map draws: `auto` follows the app's theme, or the map is pinned to `light`
 * or `dark` whatever the app is. Each device keeps its own choice (a kiosk that should not glare at
 * night, a phone read in daylight); no topic carries it.
 */
export type MapThemeChoice = 'auto' | 'light' | 'dark'

export const MAP_THEME_CHOICES: readonly MapThemeChoice[] = ['auto', 'light', 'dark']

export const MAP_THEME_LABELS: Record<MapThemeChoice, string> = {
  auto: 'Auto',
  light: 'Light',
  dark: 'Dark',
}

/** The line under the choice in each app's Map settings. */
export const MAP_THEME_HINTS: Record<MapThemeChoice, string> = {
  auto: 'The map follows the app: a light map in the light theme, a dark map in the dark theme.',
  light: 'Always a light map, whatever the app theme is.',
  dark: 'Always a dark map, whatever the app theme is. Easier on the eyes at night.',
}

/** Auto, so a device that never touches the setting keeps the map matching the app. */
export const DEFAULT_MAP_THEME: MapThemeChoice = 'auto'

/** A stored choice read back; anything unknown (an edited or older value) reads as the default. */
export function parseMapThemeChoice(stored: unknown): MapThemeChoice {
  return MAP_THEME_CHOICES.find((choice) => choice === stored) ?? DEFAULT_MAP_THEME
}

/** The look drawn once `auto` is resolved against the app's theme. */
export function resolveMapTheme(choice: MapThemeChoice, appIsDark: boolean): MapTheme {
  if (choice === 'auto') return appIsDark ? 'dark' : 'light'
  return choice
}
