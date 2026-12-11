import type { DriverRow } from '@renewvan/core/drivers'
import { DetailList, DetailRow } from '../shared/DetailList'
import { useRawBus } from '@/hooks/useRawBus'

/**
 * The Venus-style Driver page for one Driver (or one fallback row): the same rows in the same
 * order whatever the Driver reports, `—` for a value it does not. A Driver with an address of its
 * own (an ESP32 board) shows its IP address; any other runs on the Pi and shows the Pi's hostname
 * as its Host. The whole page greys while the Driver is offline. The Driver's Status is on its own
 * page, above this one.
 */
export function DriverInfoView({ row }: { row: DriverRow }) {
  const { info } = row
  const { hubStatus } = useRawBus()

  return (
    <div className={`flex flex-col gap-3 ${row.dim ? 'opacity-60' : ''}`}>
      <section aria-label="Driver" className="flex flex-col gap-3">
        <DetailList label="Driver details">
          <DetailRow label="Product" value={info?.product ?? null} />
          <DetailRow label="Version" value={row.version} />
          {info?.ip === undefined ? (
            <DetailRow label="Host" value={(info && hubStatus?.hostname) ?? null} />
          ) : (
            <DetailRow label="IP address" value={info.ip} />
          )}
          {/* "Renewvan" only when info exists without one: no info at all is not a manufacturer. */}
          <DetailRow
            label="Manufacturer"
            value={info === undefined ? null : (info.manufacturer ?? 'Renewvan')}
          />
          <DetailRow label="Source" value={info?.source ?? null} />
        </DetailList>
        {info === undefined && (
          <p className="text-muted px-1 text-xs">
            This driver publishes no info. Update it to see its product and version here.
          </p>
        )}
      </section>
    </div>
  )
}
