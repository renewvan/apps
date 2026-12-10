import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Button, Label, Popover, Radio, RadioGroup } from '@heroui/react'
import { instanceLabel } from '@renewvan/core/drivers'
import { AUTO_PRIMARY_BATTERY, starterSourceNote } from '@renewvan/core/power'
import { batteryChoiceInstances, type BatteryChoice } from '@renewvan/core/van'
import { useCommands } from '@/hooks/useCommands'
import { useLiveVan } from '@/hooks/useLiveVan'

const TITLE: Record<BatteryChoice, string> = {
  primary: 'Primary battery',
  starter: 'Starter battery',
}

/**
 * A shared battery choice (hub ADR 0019, 0037) as radios: Auto, then each instance of that kind
 * labelled like its card. The choice is the hub's, so every client follows it; the note says what
 * is actually read now, which differs from the choice while the chosen instance is absent.
 * Picking a radio applies at once.
 */
export function BatteryChoiceList({ choice }: { choice: BatteryChoice }) {
  const van = useLiveVan()
  const commands = useCommands()
  const starter = choice === 'starter'
  const choices = [
    { value: AUTO_PRIMARY_BATTERY, label: 'Auto' },
    ...batteryChoiceInstances(van, choice).map(({ id, record }) => ({
      value: id,
      label: instanceLabel(id, record, van.drivers),
    })),
  ]
  const labelOf = (id: string) => choices.find((c) => c.value === id)?.label ?? id
  const selection = van.batteryChoice[choice]
  // The battery every page reads: the choice, or Auto's pick while the chosen one is not there.
  const current = starter ? van.starterBattery : van.primaryBattery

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
            </Radio.Content>
            <Radio.Control className="border-muted! size-5! shrink-0 rounded-full! border-2!">
              <Radio.Indicator className="rounded-full! before:rounded-full! after:rounded-full!" />
            </Radio.Control>
          </Radio>
        ))}
      </RadioGroup>
      {current?.id !== undefined ? (
        <p className="text-muted px-1 text-sm">
          {current.mode === 'fallback'
            ? `${selection} is not available, using ${labelOf(current.id)}`
            : `Reading from ${labelOf(current.id)}`}
        </p>
      ) : (
        // An older Driver reports the starter battery on another device, not as an instance.
        starter &&
        van.starterBattery !== undefined && (
          <p className="text-muted px-1 text-sm">{starterSourceNote(van.starterBattery)}</p>
        )
      )}
    </div>
  )
}

/**
 * Where a shared battery choice is made on the Power page: `children` (the battery it reads now)
 * as a button that opens the choice, once there are two instances to choose between; otherwise
 * `children` as they are.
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
  if (batteryChoiceInstances(van, choice).length < 2) return children
  return (
    <Popover isOpen={open} onOpenChange={setOpen}>
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Choose the ${TITLE[choice].toLowerCase()}`}
        className="text-muted h-auto min-w-0 gap-0.5 px-1 py-0.5"
      >
        {children}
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
