const STABLE_TAG = /^v(\d+)\.(\d+)\.(\d+)$/

/** Whether `a` is a later version than `b`: major, then minor, then patch, as numbers. */
function isLater(a: readonly number[], b: readonly number[]): boolean {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] > b[i]
  }
  return false
}

/**
 * The highest stable release among `tags` (`v1.2.3`; a beta or any other tag is skipped), without
 * the `v`, or undefined when there is none. Compared as numbers, so `v0.10.0` beats `v0.9.1`.
 * vite.config.ts reads the dashboard's version from it (hub ADR 0015 stamps the release version
 * only into the tag's own commit, never into main's package.json).
 */
export function latestStable(tags: readonly string[]): string | undefined {
  let latest: number[] | undefined
  for (const tag of tags) {
    const match = STABLE_TAG.exec(tag.trim())
    if (match === null) continue
    const version = match.slice(1).map(Number)
    if (latest === undefined || isLater(version, latest)) latest = version
  }
  return latest?.join('.')
}
