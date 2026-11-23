import { act, renderHook } from '@testing-library/react-native'
import type { ReactNode } from 'react'
import { FakeClient } from './fakeMqtt'
import { LiveVanProvider, useLiveVan } from './LiveVanProvider'
import { RenewvanBusProvider } from './RenewvanBusProvider'

// The provider only feeds the bus to core's `liveVan` (tested in `packages/core`) and keeps the
// last Live van, so what a screen reads keeps its reference while its content does not change.

let mockClient: FakeClient
jest.mock('mqtt', () => ({
  __esModule: true,
  default: { connect: () => mockClient },
}))

function renderLiveVan() {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <RenewvanBusProvider config={{ url: 'ws://van.local/mqtt' }}>
      <LiveVanProvider>{children}</LiveVanProvider>
    </RenewvanBusProvider>
  )
  return renderHook(() => useLiveVan(), { wrapper })
}

async function receive(...messages: [topic: string, payload: string][]) {
  await act(() => {
    for (const [topic, payload] of messages) mockClient.message(topic, payload)
    jest.advanceTimersByTime(250)
  })
}

beforeEach(() => {
  jest.useFakeTimers()
  mockClient = new FakeClient()
})

afterEach(() => {
  jest.useRealTimers()
})

describe('LiveVanProvider', () => {
  it('needs a provider above it', async () => {
    const quiet = jest.spyOn(console, 'error').mockImplementation(() => {})
    await expect(renderHook(() => useLiveVan())).rejects.toThrow(/LiveVanProvider/)
    quiet.mockRestore()
  })

  it('reads the Live van of the bus', async () => {
    const { result } = await renderLiveVan()
    await act(() => mockClient.connect())
    await receive(['renewvan/relay/pump/state', 'true'])
    expect(result.current.relays.pump).toEqual({ state: true })
  })

  it('keeps the same Live van across a bus change it does not draw from', async () => {
    const { result } = await renderLiveVan()
    await act(() => mockClient.connect())
    await receive(['renewvan/relay/pump/state', 'true'])
    const before = result.current
    await receive(['renewvan/hub/icons', '{"relay/pump":"Droplet"}'])
    expect(result.current).toBe(before)
  })

  it('reads the tilt as unknown while its Driver is offline, though its angles stay retained', async () => {
    const { result } = await renderLiveVan()
    await act(() => mockClient.connect())
    await receive(
      ['renewvan/tilt/info', tiltInfo],
      ['renewvan/tilt/health', 'online'],
      ['renewvan/tilt/van/pitch_deg', '4'],
      ['renewvan/tilt/van/roll_deg', '1'],
      ['renewvan/tilt/van/status', '"ok"'],
    )
    expect(result.current.tilt.record).toMatchObject({ pitch_deg: 4, roll_deg: 1 })
    await receive(['renewvan/tilt/health', 'offline'])
    expect(result.current.tilt).toEqual({ record: undefined, driverOffline: true })
  })
})

const tiltInfo = JSON.stringify({
  driver: 'tilt',
  product: 'GY-521 tilt sensor',
  source: 'test',
  version: '1',
  publishes: ['tilt'],
})
