import { Sun, Zap } from 'lucide-react'
import { PhoneCard } from '@/components/PhoneCard'
import { PowerCard } from '@/components/start/PowerCard'
import { SolarCard } from '@/components/start/SolarCard'
import { useIsMobile } from '@/hooks/use-media-query'
import { useFirstSolarWithHistory } from '@/hooks/useSolarYieldHistory'
import type { PowerLayout } from '@/hooks/usePowerLayout'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useShownFlow } from '@/hooks/useShowStarter'
import { batteryChoiceOptions } from '@renewvan/core/van'
import { BatteryChoiceButton } from './BatteryChoice'
import { BatterySource } from './BatterySource'
import { ChargersCard } from './ChargersCard'
import { batterySourceLabel } from './batterySourceLabel'
import { StarterBatteryCard } from './StarterBatteryCard'
import { OrbsLayout } from './OrbsLayout'
import { TilesLayout } from './TilesLayout'
import { VanOrbsLayout } from './VanOrbsLayout'
import { VanTilesLayout } from './VanTilesLayout'

/** Days of harvest the Power page asks the hub's history for. */
const SOLAR_HISTORY_DAYS = 14

interface PowerPageProps {
  /** Tiles, Orbs, or either around the van: Settings › General › Power page. */
  layout: PowerLayout
  /** Opens a source's device in Settings, by its `instanceKey`; absent, the sources are readouts. */
  onOpenInstance?: (key: string) => void
}

/**
 * The Power page: where the van's power comes from, goes to, and what the battery is doing. The Live
 * van's one snapshot is drawn by the chosen layout, so every layout shows
 * the same numbers. The battery is the page's anchor: until it has published, there is nothing
 * to place the sources and loads around, so the page says so instead of drawing numbers it does
 * not have. With more than one battery it names the instance it reads: under the layout on the kiosk, in the card's header on a phone.
 *
 * On a phone the page is cards, as the Start page's are: the flow (the chosen layout, sized for
 * a card), the chargers while the van has any, and the solar controller's readings with its harvest
 * history. The kiosk draws the layout, with the harvest inside its Solar tile, over a one-row
 * Chargers card.
 */
export function PowerPage({ layout, onOpenInstance }: PowerPageProps) {
  const van = useLiveVan()
  const { primaryBattery: primary } = van
  const flow = useShownFlow(van.flow)
  const hasBattery = primary !== undefined
  const primaryChoice = batteryChoiceOptions(van, 'primary')
  const starterChoice = batteryChoiceOptions(van, 'starter')
  const isMobile = useIsMobile()
  // The longest chart on this page (the phone card's 14 days); the shorter tiles take what they need.
  const firstSolarRecord = useFirstSolarWithHistory(van.firstSolar, SOLAR_HISTORY_DAYS)
  const cardSource =
    batterySourceLabel(van) ?? (primaryChoice.choosable ? primaryChoice.current : undefined)
  // The phone's cards open the shared choices; the kiosk's are in Settings › General › Energy.
  // The flow's starter battery: absent while this browser hides it (`useShownFlow`).
  const starterShown = flow.starter !== undefined && starterChoice.choosable

  if (isMobile) {
    return (
      <section
        aria-label="Energy"
        data-testid="pane-energy"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-x-hidden overflow-y-auto px-4 pt-3 pb-4"
      >
        <PhoneCard
          title="Power"
          icon={<Zap className="size-4" />}
          right={
            cardSource && (
              <BatteryChoiceButton choice="primary">
                <BatterySource name={cardSource} />
              </BatteryChoiceButton>
            )
          }
          contentClassName="mt-3"
        >
          <PowerCard flow={flow} layout={layout} onOpenInstance={onOpenInstance} />
        </PhoneCard>
        {flow.starter && (
          <StarterBatteryCard
            starter={flow.starter}
            right={
              starterShown && (
                <BatteryChoiceButton choice="starter">
                  <BatterySource name={starterChoice.current ?? ''} />
                </BatteryChoiceButton>
              )
            }
          />
        )}
        <ChargersCard />
        {firstSolarRecord && (
          <PhoneCard title="Solar production" icon={<Sun className="size-4" />}>
            <SolarCard solar={firstSolarRecord} />
          </PhoneCard>
        )}
      </section>
    )
  }

  return (
    <section
      aria-label="Energy"
      data-testid="pane-energy"
      className="relative flex min-h-0 flex-1 flex-col px-8 pb-4"
    >
      {hasBattery ? (
        layout === 'van-tiles' ? (
          <VanTilesLayout flow={flow} solar={firstSolarRecord} onOpenInstance={onOpenInstance} />
        ) : layout === 'van-orbs' ? (
          <VanOrbsLayout flow={flow} onOpenInstance={onOpenInstance} />
        ) : layout === 'orbs' ? (
          <OrbsLayout flow={flow} onOpenInstance={onOpenInstance} />
        ) : (
          <TilesLayout flow={flow} solar={firstSolarRecord} onOpenInstance={onOpenInstance} />
        )
      ) : (
        <div
          role="status"
          className="text-muted flex flex-1 flex-col items-center justify-center gap-1 text-center text-sm"
        >
          <Zap aria-hidden="true" className="size-5" />
          <span className="font-semibold">Energy</span>
          No data yet
        </div>
      )}
    </section>
  )
}
