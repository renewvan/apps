import { Zap } from 'lucide-react'
import type { PowerLayout } from '@/hooks/usePowerLayout'
import type { PowerSnapshot } from '@renewvan/core/power'
import { OrbsLayout } from '@/components/power/OrbsLayout'
import { VanOrbsLayout } from '@/components/power/VanOrbsLayout'
import { VanTilesLayout } from '@/components/power/VanTilesLayout'
import { NoData } from './NoData'

/**
 * The phone Start page's power card body: the Power page's own flow view, in the layout chosen in
 * Settings › General › Power page, so the card and the page agree.
 *
 * The Tiles layout is the exception: it is a grid with fixed link columns that needs far more than a
 * phone card's width (its tiles clip at 358px), so a card that would draw Tiles draws Van tiles, the
 * same sources, battery and loads on a canvas that scales down. Until the battery has published there
 * is nothing to place the sources around, so the card says so, as the Power page does.
 *
 * The van layouts are drawn at about a third of their size here, so they raise their text
 * (`compact`). They get no solar controller: the Solar tile's week of harvest is too small to read at
 * this size, so the Start page draws it as its own card.
 *
 * Van tiles fills a box of the card's height and keeps its own aspect ratio inside it; the orbs
 * diagrams size their own box to their shape (`fit`, `compact`), so they leave no empty margin.
 */
export function PowerCard({
  flow,
  layout,
  onOpenInstance,
}: {
  flow: PowerSnapshot
  layout: PowerLayout
  /** Opens a source's device in Settings (its `instanceKey`); absent, the sources are readouts. */
  onOpenInstance?: (key: string) => void
}) {
  if (!flow.nodes.battery.present) {
    return <NoData icon={<Zap className="size-4" />} label="Power" />
  }

  if (layout === 'orbs') return <OrbsLayout flow={flow} fit onOpenInstance={onOpenInstance} />
  if (layout === 'van-orbs') {
    return <VanOrbsLayout flow={flow} compact onOpenInstance={onOpenInstance} />
  }

  return (
    // The padding leaves room for the BMS alert under the van, which the card would clip; the height
    // grows by the same 4rem to keep the canvas size.
    <div className="flex w-full flex-col py-8" style={{ height: '20rem' }}>
      <VanTilesLayout flow={flow} compact onOpenInstance={onOpenInstance} />
    </div>
  )
}
