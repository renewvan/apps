import { cameraDetails, cameraStatus } from '@renewvan/core/camera'
import type { DriverRow } from '@renewvan/core/drivers'
import { DetailList, DetailRow, LinkRow, StatusRow } from '../shared/DetailList'
import { useRawBus } from '@/hooks/useRawBus'
import { DRIVER_TONE } from './driverTone'

/**
 * One camera's device page (hub#312): its Status, address, model, stream formats, pan/tilt and
 * person detection, then a row to its live view. Greys while its Driver is offline.
 */
export function CameraView({
  id,
  drivers,
  onOpenLive,
}: {
  id: string
  drivers: readonly DriverRow[]
  /** Opens the camera live on the Cameras page. */
  onOpenLive: (id: string) => void
}) {
  const camera = useRawBus().state.cameras[id]
  if (camera === undefined) return null
  const driver = drivers.find((row) => row.key === camera.driver)
  const status = cameraStatus(camera, driver?.tone === 'offline')
  return (
    <div className={`flex flex-col gap-3 ${driver?.dim ? 'opacity-60' : ''}`}>
      <DetailList label="Camera details">
        <StatusRow label="Status" tone={DRIVER_TONE[status.tone]} text={status.text} />
        {cameraDetails(camera).map(({ label, value }) => (
          <DetailRow key={label} label={label} value={value} />
        ))}
      </DetailList>
      <DetailList label="Live">
        <LinkRow label="Live view" onOpen={() => onOpenLive(id)} />
      </DetailList>
    </div>
  )
}
