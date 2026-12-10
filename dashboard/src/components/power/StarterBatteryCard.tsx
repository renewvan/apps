import type { ReactNode } from 'react'
import { CarBattery } from 'lucide-react'
import { PhoneCard } from '@/components/PhoneCard'
import { NoData } from '@/components/start/NoData'
import { starterSourceNote, type StarterBattery } from '@renewvan/core/power'
import { CarBatteryGauge } from './CarBatteryGauge'

/**
 * The van's starter battery: its voltage, and whether its Driver calls it low (the dashboard
 * applies no threshold of its own). The phone Power page draws it when the van reports one, and the
 * Start page offers it as an optional widget. With no reading it says so, as every card does.
 */
export function StarterBatteryCard({
  starter,
  right,
}: {
  starter: StarterBattery | undefined
  /** The header's right side: on the Power page, which instance it is and where to choose it. */
  right?: ReactNode
}) {
  return (
    <PhoneCard
      title="Starter battery"
      icon={<CarBattery className="size-4" />}
      right={right}
      contentClassName="mt-2.5"
    >
      {starter ? (
        <div
          role="group"
          aria-label={`Starter battery: ${starter.voltage.toFixed(2)} volts${starter.low ? ', low' : ''}`}
          data-testid="starter-battery-card"
          className="flex flex-col items-center gap-2"
        >
          <CarBatteryGauge starter={starter} />
          <span
            className={`rounded-2xl px-2.5 py-0.5 text-xs font-semibold ${
              starter.low ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success'
            }`}
          >
            {starter.low ? 'Low' : 'OK'}
          </span>
          <span className="text-muted text-xs">{starterSourceNote(starter)}</span>
        </div>
      ) : (
        <NoData icon={<CarBattery className="size-5" />} label="Starter battery" />
      )}
    </PhoneCard>
  )
}
