import { cleanup, screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { renderSettings } from '@/test/renderSettings'
import { storedPreference } from '@/test/preferences'
import { useHiddenTemperatures } from '@/hooks/useHiddenTemperatures'

const TEMPERATURES = {
  outdoor: { name: 'Outdoor', status: 'ok', temperature_c: 9 },
  cpu: { name: 'Pi CPU', source: 'cpu', status: 'ok', temperature_c: 38 },
} as const

async function openTemperaturePage(overrides: Parameters<typeof renderSettings>[0]) {
  const rendered = renderSettings(overrides)
  const { user } = rendered
  await user.click(screen.getByRole('button', { name: /^General/ }))
  await user.click(screen.getByRole('button', { name: /^Display/ }))
  await user.click(screen.getByRole('button', { name: /^Temperature page/ }))
  return rendered
}

describe('Settings › General › Display & Appearance › Temperature page', () => {
  it('summarises how many sensors are shown on its row', async () => {
    const { user } = renderSettings({ temperatures: TEMPERATURES, hiddenTemperatures: ['cpu'] })
    await user.click(screen.getByRole('button', { name: /^General/ }))
    await user.click(screen.getByRole('button', { name: /^Display/ }))

    expect(screen.getByRole('button', { name: /^Temperature page/ })).toHaveTextContent(
      '1 of 2 sensors shown',
    )
  })

  it('hides a sensor when its switch is turned off', async () => {
    const { user } = await openTemperaturePage({
      temperatures: TEMPERATURES,
      hiddenTemperatures: ['cpu'],
    })

    await user.click(screen.getByRole('switch', { name: /Outdoor/ }))

    expect(storedPreference(useHiddenTemperatures)).toEqual(['cpu', 'outdoor'])
    cleanup()
  })

  it('shows a hidden sensor again when its switch is turned on', async () => {
    const { user } = await openTemperaturePage({
      temperatures: TEMPERATURES,
      hiddenTemperatures: ['cpu'],
    })

    await user.click(screen.getByRole('switch', { name: /Pi CPU/ }))

    expect(storedPreference(useHiddenTemperatures)).toEqual([])
  })

  it("lists the heater's External probe while one is fitted, never its Internal sensor", async () => {
    await openTemperaturePage({
      temperatures: TEMPERATURES,
      heaters: {
        cabin: { phase: 'off', internal_temperature_c: 18, external_temperature_c: 4 },
      },
    })

    expect(screen.getByRole('switch', { name: /Heater External/ })).toBeChecked()
    expect(screen.queryByRole('switch', { name: /Internal/ })).not.toBeInTheDocument()
  })

  it('lists no heater probe while none is fitted', async () => {
    await openTemperaturePage({
      temperatures: TEMPERATURES,
      heaters: { cabin: { phase: 'off', internal_temperature_c: 18 } },
    })

    expect(screen.queryByRole('switch', { name: /Heater/ })).not.toBeInTheDocument()
  })
})
