import { StarterBatteryCard } from '@/components/power/StarterBatteryCard'
import { useLiveVan } from '@/hooks/useLiveVan'

/** The starter battery's voltage: an optional widget, off in the shipped layout. */
export function StarterCard() {
  return <StarterBatteryCard starter={useLiveVan().flow.starter} />
}
