import { version as packageVersion } from '../package.json'

/**
 * The dashboard's own version, shown under Settings › Firmware. `__DASHBOARD_VERSION__` is
 * injected by vite.config.ts from the latest stable release tag: main's package.json is never
 * stamped with the release version (hub ADR 0015), so reading the file alone would show an old
 * version in dev. The package.json fallback is the only one: vite.config.ts sets no define in
 * tests or without a stable tag, as in the release image, where the build runs from the tag
 * commit without .git and the file is stamped.
 */
export const dashboardVersion: string =
  typeof __DASHBOARD_VERSION__ === 'undefined' ? packageVersion : __DASHBOARD_VERSION__
