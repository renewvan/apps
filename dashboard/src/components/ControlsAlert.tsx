import { Alert } from '@heroui/react'

/**
 * Why every control on a page is disabled, as an alert above its cards: Demo mode (informational)
 * or the page's Driver not online (a warning, with that page's own sentence). Nothing otherwise.
 */
export function ControlsAlert({
  demo,
  driverOnline,
  offline,
}: {
  demo: boolean
  driverOnline: boolean
  /** The sentence for a Driver that is not online, naming what reads Unknown. */
  offline: string
}) {
  if (!demo && driverOnline) return null
  return (
    <Alert role="status" status={demo ? 'accent' : 'warning'} className="shrink-0">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Description>
          {demo ? 'Demo mode: controls are disabled.' : offline}
        </Alert.Description>
      </Alert.Content>
    </Alert>
  )
}
