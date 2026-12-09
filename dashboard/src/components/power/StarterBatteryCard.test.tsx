import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vite-plus/test'
import { StarterBatteryCard } from './StarterBatteryCard'

describe('StarterBatteryCard', () => {
  it('reads the voltage and where it comes from, by name', () => {
    render(
      <StarterBatteryCard
        starter={{ voltage: 12.43, low: false, source: 'charger', name: 'Orion XS' }}
      />,
    )
    expect(screen.getByRole('group', { name: 'Starter battery: 12.43 volts' })).toBeInTheDocument()
    expect(screen.getByText('OK')).toBeInTheDocument()
    expect(screen.getByText('Read at the Orion XS input')).toBeInTheDocument()
  })

  it('says Low when the driver does', () => {
    render(<StarterBatteryCard starter={{ voltage: 11.6, low: true, source: 'battery' }} />)
    expect(screen.getByText('Low')).toBeInTheDocument()
    expect(screen.getByText('Read by the battery monitor')).toBeInTheDocument()
  })

  it('says there is no data without a reading', () => {
    render(<StarterBatteryCard starter={undefined} />)
    expect(screen.getByText('No data yet')).toBeInTheDocument()
  })
})
