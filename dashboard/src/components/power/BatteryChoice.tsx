import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, Label, Popover, Radio, RadioGroup } from '@heroui/react'
import { batteryChoiceOptions, type BatteryChoice } from '@renewvan/core/van'
import { useCommands } from '@/hooks/useCommands'
import { useLiveVan } from '@/hooks/useLiveVan'
import { Group } from '../settings/shared/Group'

const TITLE: Record<BatteryChoice, string> = {
  primary: 'Primary battery',
  starter: 'Starter battery',
}

/**
 * A shared battery choice (hub ADR 0019, 0037) as radios: Auto, then each instance of that kind
 * labelled like its card (`batteryChoiceOptions`, the phone app's too). The choice is the hub's, so
 * every client follows it; the note says what is actually read now, which differs from the choice
 * while the chosen instance is absent. Picking a radio applies at once.
 */
export function BatteryChoiceList({ choice }: { choice: BatteryChoice }) {
  const van = useLiveVan()
  const commands = useCommands()
  const starter = choice === 'starter'
  const { options: choices, selection, note } = batteryChoiceOptions(van, choice)

  return (
    <div className="flex flex-col gap-3">
      <RadioGroup
        aria-label={TITLE[choice]}
        value={selection}
        onChange={starter ? commands.setStarterBattery : commands.setPrimaryBattery}
        className="border-border bg-surface divide-border divide-y overflow-hidden rounded-2xl border"
      >
        {choices.map((c) => (
          // HeroUI's component CSS is unlayered, so the row layout and the round control need `!`.
          <Radio
            key={c.value}
            value={c.value}
            className="data-[selected=true]:[&_[data-slot=radio-control]]:border-accent! relative min-h-11 w-full flex-row! items-center! gap-3! px-3.5 py-3"
          >
            <Radio.Content className="static! flex-1 after:absolute after:inset-0">
              <Label className="text-sm font-medium">{c.label}</Label>
              {c.description && <p className="text-muted text-xs">{c.description}</p>}
            </Radio.Content>
            <Radio.Control className="border-muted! size-5! shrink-0 rounded-full! border-2!">
              <Radio.Indicator className="rounded-full! before:rounded-full! after:rounded-full!" />
            </Radio.Control>
          </Radio>
        ))}
      </RadioGroup>
      {note !== undefined && <p className="text-muted px-1 text-sm">{note}</p>}
    </div>
  )
}

/**
 * Both shared battery choices in Settings › General › Energy page, each while the van has an
 * instance of its kind: the same radios the Energy page's buttons open.
 */
export function BatteryChoiceGroups() {
  const van = useLiveVan()
  return (['primary', 'starter'] as const)
    .filter((choice) => batteryChoiceOptions(van, choice).choosable)
    .map((choice) => (
      <Group key={choice} title={TITLE[choice]}>
        <BatteryChoiceList choice={choice} />
        <p className="text-muted px-1 text-sm">
          One choice shared by every screen of this van, the phone app included.
        </p>
      </Group>
    ))
}

/**
 * Where a shared battery choice is made on the Energy page: `children` (the battery it reads now)
 * as a button that opens the choice, while the van has an instance of that kind (reporting or
 * not, so a choice of a silent one can still be undone); otherwise `children` as they are.
 */
export function BatteryChoiceButton({
  choice,
  children,
}: {
  choice: BatteryChoice
  children: ReactNode
}) {
  const van = useLiveVan()
  const [open, setOpen] = useState(false)
  if (!batteryChoiceOptions(van, choice).choosable) return children
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      {/* Named by its text first (WCAG 2.5.3), at least 24 px tall for a finger (2.5.8). */}
      <Button
        variant="ghost"
        size="sm"
        className="text-muted h-auto min-h-8 min-w-0 gap-0.5 px-2 py-1"
      >
        {children}
        <span className="sr-only">, choose the {TITLE[choice].toLowerCase()}</span>
        <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />
      </Button>
      <Popover.Content className="w-72">
        <Popover.Dialog className="flex max-h-[calc(100dvh-5rem)] flex-col gap-2 text-sm">
          <Popover.Heading className="text-sm font-medium">{TITLE[choice]}</Popover.Heading>
          <div className="min-h-0 overflow-y-auto overscroll-contain">
            <BatteryChoiceList choice={choice} />
          </div>
        </Popover.Dialog>
      </Popover.Content>
    </Popover>
  )
}
