import {
  batterySummary,
  chargerSummary,
  instanceKey,
  instanceLabel,
  ownerName,
  solarSummary,
  type Figure,
  type InstanceType,
} from '@renewvan/core/drivers'
import { compareInstanceIds } from '@renewvan/core/power'
import { EntityCard } from '../shared/EntityCard'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useRawBus } from '@/hooks/useRawBus'

/** The types this view lists; GPS, temperature and relays have a view of their own. */
type ListedType = Extract<InstanceType, 'battery' | 'solar' | 'charger'>

const EMPTY_TEXT: Record<ListedType, string> = {
  battery: 'No batteries found. Waiting for a Driver to publish.',
  solar: 'No solar controllers found. Waiting for a Driver to publish.',
  charger: 'No chargers found. Waiting for a Driver to publish.',
}

const LIST_LABEL: Record<ListedType, string> = {
  battery: 'Batteries',
  solar: 'Solar Chargers',
  charger: 'Chargers',
}

interface InstanceRecord {
  name?: string
  driver?: string
}

interface InstanceEntry {
  id: string
  record: InstanceRecord
  summary: Figure[]
}

/** The instances of one type in id order, each with its readings. */
function entriesOf<T extends InstanceRecord>(
  records: Record<string, T>,
  summary: (record: T) => Figure[],
  only: readonly string[] | undefined,
): InstanceEntry[] {
  return Object.keys(records)
    .filter((id) => only === undefined || only.includes(id))
    .sort(compareInstanceIds)
    .map((id) => ({ id, record: records[id], summary: summary(records[id]) }))
}

/**
 * Settings › Drivers › Batteries, Solar or Chargers: every instance of one entity type on the bus,
 * read-only, whichever Driver publishes it (so one bank's two sources sit side by side). A card per
 * instance: its label, its owning Driver and its live key readings; a measurement the instance has
 * not published reads `—`. Each card opens the instance's own page (`InstanceView`). The batteries
 * view lists leisure and starter batteries alike. Opened from a Driver's page, it lists only that
 * Driver's instances (`ids`), the ones its page counts.
 */
export function InstancesView({
  type,
  ids,
  onOpen,
}: {
  type: ListedType
  /** Only these instances: a Driver's, when opened from its page. Every one without. */
  ids?: readonly string[]
  /** Opens one instance's own page, by its `instanceKey`. */
  onOpen: (key: string) => void
}) {
  const { drivers } = useLiveVan()
  const { state } = useRawBus()
  const { batteries, solar, chargers } = state
  const entries =
    type === 'battery'
      ? entriesOf(batteries, batterySummary, ids)
      : type === 'solar'
        ? entriesOf(solar, solarSummary, ids)
        : entriesOf(chargers, chargerSummary, ids)

  if (entries.length === 0) {
    return (
      <p className="border-border bg-surface text-muted rounded-2xl border px-3.5 py-3 text-sm">
        {EMPTY_TEXT[type]}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ul aria-label={LIST_LABEL[type]} className="flex flex-col gap-2">
        {entries.map(({ id, record, summary }) => (
          <li key={id}>
            <EntityCard
              label={instanceLabel(id, record, drivers)}
              subtitle={`Driver: ${ownerName(record, drivers) ?? '—'}`}
              summary={summary}
              onOpen={() => onOpen(instanceKey(type, id))}
            />
          </li>
        ))}
      </ul>
    </div>
  )
}
