import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { EMPTY_VAN_DETAILS, type VanDetails } from '@renewvan/core/vanDetails'
import { LOCAL_VAN_DETAILS_KEY, useShareLocalVanDetails } from './useShareLocalVanDetails'

const keep = (details: Partial<VanDetails>) =>
  window.localStorage.setItem(LOCAL_VAN_DETAILS_KEY, JSON.stringify(details))

function share(shared: VanDetails | null) {
  const setVanDetail = vi.fn()
  const hook = renderHook(({ hub }) => useShareLocalVanDetails(hub, setVanDetail), {
    initialProps: { hub: shared },
  })
  return { setVanDetail, ...hook }
}

afterEach(() => window.localStorage.clear())

describe('useShareLocalVanDetails', () => {
  it("sends this browser's details once the hub's arrive empty, then forgets its copy", () => {
    keep({ name: 'Bluey', plate: '1234 ABC' })
    const { setVanDetail, rerender } = share(null)
    expect(setVanDetail).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(LOCAL_VAN_DETAILS_KEY)).not.toBeNull()

    rerender({ hub: EMPTY_VAN_DETAILS })

    expect(setVanDetail.mock.calls).toEqual([
      ['name', 'Bluey'],
      ['plate', '1234 ABC'],
    ])
    expect(window.localStorage.getItem(LOCAL_VAN_DETAILS_KEY)).toBeNull()
  })

  it('sends nothing when the hub has details already, and still forgets its copy', () => {
    keep({ name: 'Old name' })
    const { setVanDetail } = share({ ...EMPTY_VAN_DETAILS, name: 'Bluey' })
    expect(setVanDetail).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(LOCAL_VAN_DETAILS_KEY)).toBeNull()
  })

  it('does nothing in a browser that kept nothing', () => {
    const { setVanDetail } = share(EMPTY_VAN_DETAILS)
    expect(setVanDetail).not.toHaveBeenCalled()
  })

  it('reads an unreadable copy as nothing kept, and forgets it', () => {
    window.localStorage.setItem(LOCAL_VAN_DETAILS_KEY, '{not json')
    const { setVanDetail } = share(EMPTY_VAN_DETAILS)
    expect(setVanDetail).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(LOCAL_VAN_DETAILS_KEY)).toBeNull()
  })
})
