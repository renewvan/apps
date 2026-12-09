import { Waypoints } from 'lucide-react'
import { PhoneCard } from '@/components/PhoneCard'
import { BatterySource } from '@/components/power/BatterySource'
import { batterySourceLabel } from '@/components/power/batterySourceLabel'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useShownFlow } from '@/hooks/useShowStarter'
import { PowerCard } from '../PowerCard'
import type { StartWidgetProps } from './types'

/** The power flow, drawn as the Power page's layout choice calls for. */
export function PowerFlowCard({ powerLayout, onOpenInstance }: StartWidgetProps) {
  const van = useLiveVan()
  const flow = useShownFlow(van.flow)
  const source = batterySourceLabel(van)

  return (
    <PhoneCard
      title="Power flow"
      icon={<Waypoints className="size-4" />}
      right={source && <BatterySource name={source} />}
      contentClassName="mt-3"
    >
      <PowerCard flow={flow} layout={powerLayout} onOpenInstance={onOpenInstance} />
    </PhoneCard>
  )
}
