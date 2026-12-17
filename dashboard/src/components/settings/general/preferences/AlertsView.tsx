import { Label, Switch } from '@heroui/react'
import { useAlertsEnabled } from '@/hooks/useAlertsEnabled'
import { useCommands } from '@/hooks/useCommands'
import { useRawBus } from '@/hooks/useRawBus'

/**
 * The Alerts toggles. Show alert notifications is this browser's own: muting only suppresses the
 * toast; alerts are still tracked and recorded in history. Person alerts is the hub's armed switch
 * (hub ADR 0041), shared by every client: whether the hub pushes person Detections to the phones.
 * The whole row is the hit area, so `Switch` and `Switch.Content` both fill the width and the
 * padding lives inside the content.
 */
export function AlertsView() {
  const [alertsEnabled, setAlertsEnabled] = useAlertsEnabled()
  const { armed, status } = useRawBus()
  const { setArmed } = useCommands()

  return (
    <div className="flex flex-col gap-3">
      <div className="border-border bg-surface overflow-hidden rounded-2xl border">
        <Switch className="w-full" isSelected={alertsEnabled} onChange={setAlertsEnabled}>
          <Switch.Content className="w-full justify-between px-3.5 py-3">
            <Label>Show alert notifications</Label>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
      </div>
      <div className="border-border bg-surface overflow-hidden rounded-2xl border">
        {/* Unreported reads armed, as the hub does. */}
        <Switch
          className="w-full"
          isSelected={armed !== false}
          isDisabled={status !== 'connected'}
          onChange={setArmed}
        >
          <Switch.Content className="w-full justify-between gap-3 px-3.5 py-3">
            <Label className="flex flex-col items-start gap-0.5">
              Person alerts
              <span className="text-muted text-xs font-normal">
                The hub pushes a camera&apos;s person detections to the phones
              </span>
            </Label>
            <Switch.Control>
              <Switch.Thumb />
            </Switch.Control>
          </Switch.Content>
        </Switch>
      </div>
    </div>
  )
}
