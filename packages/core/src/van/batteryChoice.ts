import { instanceLabel } from '../drivers'
import { AUTO_PRIMARY_BATTERY, starterSourceNote } from '../power'
import { isStarterBattery, type Battery } from '../types'
import { instanceStateText, type LiveInstance, type LiveVan } from './liveVan'

/** One of the shared battery choices (hub ADR 0019, 0037): the headline leisure battery, or the starter battery. */
export type BatteryChoice = 'primary' | 'starter'

/**
 * The battery instances a shared choice picks among, reporting or not, by id: the leisure ones for
 * the Primary battery, the starter ones for the Starter battery.
 */
export function batteryChoiceInstances(
  van: Pick<LiveVan, 'instances'>,
  choice: BatteryChoice,
): LiveInstance<Battery>[] {
  return van.instances.battery.filter(
    ({ record }) => isStarterBattery(record) === (choice === 'starter'),
  )
}

/** A shared battery choice as both apps draw it: the radios, and what every screen reads now. */
export interface BatteryChoiceOptions {
  /** `auto` or an instance id, as the hub holds it. */
  selection: string
  /**
   * Auto, then each instance of that kind labelled like its card (`instanceLabel`); one that is
   * not reporting says so in `description`, as the reason a choice of it falls back to Auto.
   */
  options: { value: string; label: string; description?: string }[]
  /**
   * True with one instance or more, so the choice is always findable (Auto or that one); false with
   * none, or only an older Driver's reading.
   */
  choosable: boolean
  /** The label of the instance every screen reads now; absent with none, or an older Driver's reading. */
  current: string | undefined
  /** What is read now, in words, under the radios. */
  note: string | undefined
}

export function batteryChoiceOptions(
  van: Pick<
    LiveVan,
    'instances' | 'drivers' | 'batteryChoice' | 'primaryBattery' | 'starterBattery'
  >,
  choice: BatteryChoice,
): BatteryChoiceOptions {
  const instances = batteryChoiceInstances(van, choice)
  const options = [
    { value: AUTO_PRIMARY_BATTERY, label: 'Auto' },
    ...instances.map(({ id, state, record }) => ({
      value: id,
      label: instanceLabel(id, record, van.drivers),
      ...(state === 'reporting' ? {} : { description: instanceStateText('battery', state) }),
    })),
  ]
  const selection = van.batteryChoice[choice]
  // The battery every screen reads: the choice, or Auto's pick while the chosen one is not there.
  const read = choice === 'starter' ? van.starterBattery : van.primaryBattery
  const current =
    read?.id === undefined
      ? undefined
      : (options.find((option) => option.value === read.id)?.label ?? read.id)
  const note =
    read === undefined
      ? undefined
      : current === undefined
        ? // An older Driver reports the starter battery on another device, not as an instance.
          starterSourceNote(read as NonNullable<LiveVan['starterBattery']>)
        : read.mode === 'fallback'
          ? `${selection} is not available, using ${current}`
          : `Reading from ${current}`
  return { selection, options, choosable: instances.length > 0, current, note }
}
