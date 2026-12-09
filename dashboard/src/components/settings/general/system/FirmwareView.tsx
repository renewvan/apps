import { DetailList, DetailRow } from '../../shared/DetailList'
import { useLiveVan } from '@/hooks/useLiveVan'
import { useRawBus } from '@/hooks/useRawBus'
import { dashboardVersion } from '@/version'

/**
 * The firmware on the van: the hub (the Pi's compose stack and schema) first, then the dashboard's
 * own build (`v0.38.0`, the latest release tag in dev), then one row per Driver, worded exactly as
 * on the Drivers page (`v0.8.0`, `dev`, `Unknown`, `offline, last seen v0.1.0`). The hub reads
 * `Unknown` until it has published a version: before the first message, or from a Pi not yet
 * redeployed. Read-only.
 */
export function FirmwareView() {
  const { drivers } = useLiveVan()
  const { hubStatus } = useRawBus()

  return (
    <DetailList label="Firmware">
      <DetailRow label="Hub" value={hubStatus?.version ?? 'Unknown'} />
      <DetailRow label="Dashboard" value={`v${dashboardVersion}`} />
      {drivers.map((row) => (
        <DetailRow key={row.key} label={row.name} value={row.version} />
      ))}
    </DetailList>
  )
}
