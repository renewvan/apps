import { describe, expect, it } from 'vite-plus/test'
import { latestStable } from './releaseVersion.ts'

describe('latestStable', () => {
  it('compares versions as numbers, so v0.10.0 beats v0.9.1, and skips a beta', () => {
    expect(latestStable(['v0.9.1', 'v0.10.0', 'v0.11.0-beta.1'])).toBe('0.10.0')
  })

  it('picks the highest whatever order git lists the tags in', () => {
    expect(latestStable(['v1.0.0', 'v0.38.0', 'v1.0.10', 'v1.0.9'])).toBe('1.0.10')
  })

  it('ignores anything that is not a v<major>.<minor>.<patch> tag', () => {
    expect(latestStable(['', '  ', 'v1.2', 'v1.2.3.4', 'release-2.0.0', 'v2.0.0-rc.1'])).toBe(
      undefined,
    )
  })

  it('reads the tags as `git tag` prints them, one per line with surrounding whitespace', () => {
    expect(latestStable([' v0.37.0', 'v0.38.0 '])).toBe('0.38.0')
  })

  it('has no version without a stable tag', () => {
    expect(latestStable([])).toBe(undefined)
  })
})
