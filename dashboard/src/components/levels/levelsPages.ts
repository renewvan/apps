/** The pages the phone's Levels tab holds, each still its own `?page=` in the URL. */
export const LEVELS_PAGES = [
  { id: 'tanks', label: 'Tanks' },
  { id: 'temperature', label: 'Temperature' },
] as const

export type LevelsPageId = (typeof LEVELS_PAGES)[number]['id']

export function isLevelsPage(id: string): id is LevelsPageId {
  return LEVELS_PAGES.some((page) => page.id === id)
}
