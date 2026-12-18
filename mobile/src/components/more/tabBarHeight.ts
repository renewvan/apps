import { useSyncExternalStore } from 'react'

// The native tab bar's height, which `NativeTabs` does not expose: the tabs' root height less a tab
// page's, which `TabStack` reports. On iOS the bar floats over the page, so this reads 0 there.

const listeners = new Set<() => void>()
let pageHeight = 0

/** Called by every tab's stack when it lays out: the height a tab page gets above the bar. */
export function reportTabPageHeight(height: number) {
  if (height === pageHeight) return
  pageHeight = height
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The bar's height given the tabs' root height; 0 until both are known. */
export function tabBarHeight(rootHeight: number, tabPageHeight: number): number {
  return tabPageHeight > 0 && rootHeight > tabPageHeight ? rootHeight - tabPageHeight : 0
}

export function useTabBarHeight(rootHeight: number): number {
  return tabBarHeight(
    rootHeight,
    useSyncExternalStore(subscribe, () => pageHeight),
  )
}
