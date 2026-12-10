import { instanceLabel } from '@renewvan/core/drivers'
import { AUTO_PRIMARY_BATTERY, starterSourceNote } from '@renewvan/core/power'
import { useCommands } from '@/bus/commands'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { Note, RadioList } from '@/components/settings/kit'
import { isStarterBattery } from '@/types'

/** Which of the shared battery choices (hub ADR 0019, 0037): the headline leisure battery, or the starter battery. */
export type BatteryChoice = 'primary' | 'starter'

/**
 * A shared battery choice, opened from its card on Energy: Auto or one of that kind's instances,
 * and which one every screen reads now. Both `auto` values are the same string.
 */
export function BatteryChoiceView({ choice }: { choice: BatteryChoice }) {
  const van = useLiveVan()
  const commands = useCommands()
  const starter = choice === 'starter'
  const options = [
    { value: AUTO_PRIMARY_BATTERY, label: 'Auto' },
    ...van.instances.battery
      .filter(({ record }) => isStarterBattery(record) === starter)
      .map(({ id, record }) => ({ value: id, label: instanceLabel(id, record, van.drivers) })),
  ]
  const labelOf = (id: string) => options.find((option) => option.value === id)?.label ?? id
  const selection = van.batteryChoice[choice]
  // The battery every screen reads: the choice, or Auto's pick while the chosen one is not there.
  const current = starter ? van.starterBattery : van.primaryBattery
  return (
    <>
      <RadioList
        label={starter ? 'Starter battery' : 'Primary battery'}
        options={options}
        value={selection}
        onChange={starter ? commands.setStarterBattery : commands.setPrimaryBattery}
      />
      {current?.id !== undefined ? (
        <Note>
          {current.mode === 'fallback'
            ? `${selection} is not available, using ${labelOf(current.id)}`
            : `Reading from ${labelOf(current.id)}`}
        </Note>
      ) : (
        // An older Driver reports the starter battery on another device, not as an instance.
        van.starterBattery !== undefined &&
        starter && <Note>{starterSourceNote(van.starterBattery)}</Note>
      )}
      <Note>
        {starter
          ? 'The starter battery Energy, Home and the dashboard show. It is one choice shared by every screen of this van; whether this phone draws it in the power diagram is in Settings › Energy.'
          : 'The battery Energy, Home and the dashboard read. It is one choice shared by every screen of this van.'}
      </Note>
    </>
  )
}
