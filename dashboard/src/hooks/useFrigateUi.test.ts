import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import { useFrigateUi } from './useFrigateUi'

function answer(body: string, status = 200) {
  const fetchMock = vi.fn(async () => new Response(body, { status }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

describe('useFrigateUi', () => {
  afterEach(() => vi.unstubAllGlobals())

  it("is true when the hub's /frigate answers a Frigate version", async () => {
    const fetchMock = answer('0.18.4-e078001')
    const { result } = renderHook(() => useFrigateUi())
    await waitFor(() => expect(result.current).toBe(true))
    expect(fetchMock).toHaveBeenCalledWith('/frigate/api/version')
  })

  it("stays false on the Kiosk, whose nginx answers the dashboard's own HTML", async () => {
    const fetchMock = answer('<!doctype html><html></html>')
    const { result } = renderHook(() => useFrigateUi())
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(result.current).toBe(false)
  })

  it('stays false when the hub runs without Frigate', async () => {
    const fetchMock = answer('Bad Gateway', 502)
    const { result } = renderHook(() => useFrigateUi())
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())
    expect(result.current).toBe(false)
  })
})
