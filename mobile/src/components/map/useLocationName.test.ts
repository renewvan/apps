import { renderHook, waitFor } from '@testing-library/react-native'
import { useLocationName } from './useLocationName'

const answer = (body: unknown) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) })

describe('useLocationName', () => {
  const fetchMock = jest.fn()
  beforeEach(() => {
    fetchMock.mockReset()
    global.fetch = fetchMock as unknown as typeof fetch
  })

  it('names the place once per ~110 m cell, identifying the app to Nominatim', async () => {
    fetchMock.mockReturnValue(answer({ address: { town: 'Hastings' } }))
    const { result, rerender } = await renderHook(
      ({ lat, lon }: { lat: number; lon: number }) => useLocationName(lat, lon),
      { initialProps: { lat: 50.85401, lon: 0.57301 } },
    )

    await waitFor(() => expect(result.current).toBe('Hastings'))
    await rerender({ lat: 50.85402, lon: 0.57302 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain('lat=50.854&lon=0.573')
    expect(init.headers['User-Agent']).toMatch(/Renewvan/)
    expect(init.credentials).toBe('omit')
  })

  it('keeps the last name when a lookup fails, and looks nothing up without a position', async () => {
    fetchMock.mockReturnValueOnce(answer({ address: { city: 'Freiburg' } }))
    const { result, rerender } = await renderHook(
      ({ lat, lon }: { lat?: number; lon?: number }) => useLocationName(lat, lon),
      { initialProps: { lat: 47.9958, lon: 7.8528 } as { lat?: number; lon?: number } },
    )
    await waitFor(() => expect(result.current).toBe('Freiburg'))

    fetchMock.mockRejectedValueOnce(new Error('offline'))
    await rerender({ lat: 48.1, lon: 7.9 })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    expect(result.current).toBe('Freiburg')

    await rerender({})
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
