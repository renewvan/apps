import { batteryChoiceOptions, type BatteryChoice } from '@renewvan/core/van'
import { useCommands } from '@/bus/commands'
import { useLiveVan } from '@/bus/LiveVanProvider'
import { Note, RadioList } from '@/components/settings/kit'

/**
 * A shared battery choice, opened from its card on Energy: Auto or one of that kind's instances,
 * and which one every screen reads now (`batteryChoiceOptions`, the dashboard's too).
 */
export function BatteryChoiceView({ choice }: { choice: BatteryChoice }) {
  const van = useLiveVan()
  const commands = useCommands()
  const starter = choice === 'starter'
  const { options, selection, note } = batteryChoiceOptions(van, choice)
  return (
    <>
      <RadioList
        label={starter ? 'Starter battery' : 'Primary battery'}
        options={options}
        value={selection}
        onChange={starter ? commands.setStarterBattery : commands.setPrimaryBattery}
      />
      {note !== undefined && <Note>{note}</Note>}
      <Note>
        {starter
          ? 'The starter battery Energy, Home and the dashboard show. It is one choice shared by every screen of this van; whether this phone draws it in the power diagram is in Settings › Energy.'
          : 'The battery Energy, Home and the dashboard read. It is one choice shared by every screen of this van.'}
      </Note>
    </>
  )
}
