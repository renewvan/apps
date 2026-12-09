import { Label, Slider, Switch, ToggleButton, ToggleButtonGroup } from '@heroui/react'
import type { AutoSleepTimeoutMinutes } from '@/hooks/useRenewvanBus'
import { Card } from '../shared/ChoiceRow'
import { Group } from '../shared/Group'
import { useRawBus } from '@/hooks/useRawBus'
import { useCommands } from '@/hooks/useCommands'

const TIMEOUT_CHOICES: AutoSleepTimeoutMinutes[] = [1, 5, 15, 30]

function isTimeoutChoice(value: number): value is AutoSleepTimeoutMinutes {
  return TIMEOUT_CHOICES.some((choice) => choice === value)
}

const TICKS = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]

/** Decorative 0-100 scale under the slider (the prototype's variant A); the `NN%` readout carries the value. */
function BrightnessScale() {
  return (
    <div
      aria-hidden="true"
      className="text-muted mt-1 flex w-full items-center justify-between gap-1 px-3 text-xs font-medium"
    >
      {TICKS.map((tick, i) => (
        <span key={tick} className="flex w-0 flex-col items-center justify-center gap-1">
          <span className={i % 2 === 0 ? 'bg-muted/70 h-1 w-px' : 'bg-muted/70 h-0.5 w-px'} />
          <span className={i % 2 === 0 ? '' : 'opacity-0'}>{tick}</span>
        </span>
      ))}
    </div>
  )
}

/** Label, live `NN%` readout (a dash while unknown) and the slider that drives it. */
function BrightnessRow() {
  const { brightness } = useRawBus().kiosk
  const { setKioskBrightness } = useCommands()

  return (
    <div className="px-3.5 py-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">Brightness</span>
        <span className="text-muted text-xs tabular-nums">
          {brightness === null ? '—' : `${brightness}%`}
        </span>
      </div>
      <Slider
        className="mt-3 w-full"
        aria-label="Brightness"
        value={brightness ?? 0}
        isDisabled={brightness === null}
        // The screen dims as the driver drags, so every move is a command. Not
        // `onChangeEnd` as well: a key press fires both, and the final value would go out twice.
        onChange={(value) => setKioskBrightness(typeof value === 'number' ? value : value[0])}
      >
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>
      <BrightnessScale />
    </div>
  )
}

/** Whole-row switch: padding sits inside `Switch.Content`, so the label area toggles too. */
function AutoSleepRow() {
  const { autoSleepEnabled } = useRawBus().kiosk
  const { setKioskAutoSleepEnabled } = useCommands()

  return (
    <Switch
      className="w-full"
      isSelected={autoSleepEnabled ?? false}
      isDisabled={autoSleepEnabled === null}
      onChange={setKioskAutoSleepEnabled}
    >
      <Switch.Content className="w-full items-start justify-between px-3.5 py-3">
        <Label className="flex flex-col text-sm font-medium">
          Auto-sleep
          {autoSleepEnabled === true && (
            <span className="text-muted absolute top-11 text-xs">Sleep after</span>
          )}
        </Label>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
    </Switch>
  )
}

/** Shown only while auto-sleep is on. Re-tapping the selected value sends nothing. */
function SleepAfterRow() {
  const { autoSleepTimeoutMinutes } = useRawBus().kiosk
  const { setKioskAutoSleepTimeoutMinutes } = useCommands()

  return (
    <div className="flex items-center justify-end gap-3 px-3.5 pb-3">
      <ToggleButtonGroup
        aria-label="Sleep after"
        selectionMode="single"
        disallowEmptySelection
        isDisabled={autoSleepTimeoutMinutes === null}
        selectedKeys={
          new Set(autoSleepTimeoutMinutes === null ? [] : [String(autoSleepTimeoutMinutes)])
        }
        onSelectionChange={(keys) => {
          const key = [...keys][0]
          if (key === undefined) return
          const next = Number(key)
          // HeroUI re-fires the selection on a re-tap of the selected item.
          if (isTimeoutChoice(next) && next !== autoSleepTimeoutMinutes) {
            setKioskAutoSleepTimeoutMinutes(next)
          }
        }}
      >
        {TIMEOUT_CHOICES.map((minutes, index) => (
          <ToggleButton key={minutes} id={String(minutes)}>
            {index > 0 && <ToggleButtonGroup.Separator />}
            {minutes}m
          </ToggleButton>
        ))}
      </ToggleButtonGroup>
    </div>
  )
}

/** Dev only: the kiosk navbar's pin, which resets on reload, set from here or `?flag.nav-pinned=1`. */
function PinNavbarRow({
  navPinned,
  onNavPinnedChange,
}: Pick<DashboardViewProps, 'navPinned' | 'onNavPinnedChange'>) {
  if (navPinned === undefined || !onNavPinnedChange) return null

  return (
    <div className="border-border bg-surface overflow-hidden rounded-2xl border">
      <Switch className="w-full" isSelected={navPinned} onChange={onNavPinnedChange}>
        <Switch.Content className="w-full justify-between gap-3 px-3.5 py-3">
          <Label className="flex flex-col items-start gap-0.5 text-sm font-medium">
            Pin navbar
            <span className="text-muted text-xs font-normal">
              {navPinned ? 'Always visible' : 'Hides after a moment of inactivity'}
            </span>
          </Label>
          <Switch.Control>
            <Switch.Thumb />
          </Switch.Control>
        </Switch.Content>
      </Switch>
    </div>
  )
}

interface DashboardViewProps {
  /** Dev only: whether the kiosk navbar is pinned open. Absent on a phone and in a built kiosk. */
  navPinned?: boolean
  onNavPinnedChange?: (pinned: boolean) => void
}

/** Whole-row switch: the kiosk's screen awake (on) or asleep (off), as the header's sleep button. */
function ScreenOnRow() {
  const { power } = useRawBus().kiosk
  const { setKioskDisplayPower } = useCommands()

  return (
    <Switch
      className="w-full"
      isSelected={power === 'on'}
      isDisabled={power === null}
      onChange={setKioskDisplayPower}
    >
      <Switch.Content className="w-full justify-between gap-3 px-3.5 py-3">
        <Label className="flex flex-col items-start gap-0.5 text-sm font-medium">
          Screen on
          <span className="text-muted text-xs font-normal">
            {power === null ? 'Not reported' : power === 'on' ? 'Awake' : 'Asleep'}
          </span>
        </Label>
        <Switch.Control>
          <Switch.Thumb />
        </Switch.Control>
      </Switch.Content>
    </Switch>
  )
}

/**
 * Settings › Hub › Dashboard (`?view=kiosk`): the kiosk's screen, as the mobile app's Dashboard
 * screen. Screen (awake or asleep, brightness), Auto-sleep (and its timeout) and, in a dev build on
 * the kiosk, Navigation (the navbar's pin). These are the kiosk host plugin's topics, so the mobile
 * app shows the same values; one the kiosk has not reported stays disabled.
 */
export function DashboardView({ navPinned, onNavPinnedChange }: DashboardViewProps) {
  const { autoSleepEnabled } = useRawBus().kiosk

  return (
    <div className="flex flex-col gap-4">
      <Group title="Screen">
        <Card>
          <ScreenOnRow />
        </Card>
        <Card>
          <BrightnessRow />
        </Card>
      </Group>
      <Group title="Auto-sleep">
        <Card>
          <AutoSleepRow />
          {autoSleepEnabled === true && <SleepAfterRow />}
        </Card>
      </Group>
      {navPinned !== undefined && onNavPinnedChange && (
        <Group title="Navigation">
          <PinNavbarRow navPinned={navPinned} onNavPinnedChange={onNavPinnedChange} />
        </Group>
      )}
    </div>
  )
}
