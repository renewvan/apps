import type { BluetoothOffer } from '@renewvan/core/winterMode'
import { useIsFocused } from 'expo-router'
import { useState } from 'react'
import { useHubUnreachable } from '@/bus/useHubUnreachable'
import { NativeButton, NativeSheet } from '@/components/native'
import { openSettings } from '@/components/settings/routes'
import { useWinterMemory } from '@/winterMode/WinterMemoryProvider'

/**
 * The van is out of reach: its values may be stale. Near the van the phone can still reach a relay
 * board over Bluetooth: Hub wake first while it remembers Winter mode, and Direct control (core's
 * `bluetoothOffer`). Comes up once per outage, over the tabs; "No, thanks" keeps it down until the
 * van has been back and dropped again.
 */
export function UnreachableSheet() {
  const unreachable = useHubUnreachable()
  const { offer } = useWinterMemory()
  const focused = useIsFocused()
  const [dismissed, setDismissed] = useState(false)
  // The van is back: the next outage starts afresh.
  if (!unreachable && dismissed) setDismissed(false)

  const go = (view: 'hub-wake' | 'direct-control') => {
    setDismissed(true)
    openSettings(view)
  }
  const { title, message } = TEXT[offer.hubWake]
  return (
    <NativeSheet
      isOpen={unreachable && !dismissed && focused}
      onClose={() => setDismissed(true)}
      title={title}
      message={message}
    >
      <NativeButton label="No, thanks" variant="text" onPress={() => setDismissed(true)} />
      {offer.directControl ? (
        <NativeButton
          label="Direct control"
          accessibilityLabel="Direct control over Bluetooth"
          variant={offer.hubWake === 'prominent' ? 'outlined' : 'filled'}
          onPress={() => go('direct-control')}
        />
      ) : null}
      {offer.hubWake === 'prominent' ? (
        <NativeButton label="Wake hub" onPress={() => go('hub-wake')} />
      ) : null}
    </NativeSheet>
  )
}

const TEXT: Record<BluetoothOffer['hubWake'], { title: string; message: string }> = {
  quiet: {
    title: 'The hub is offline',
    message:
      'Values on screen may be out of date. Near the van, you can still switch its lights and relays over Bluetooth.',
  },
  prominent: {
    title: 'The hub is powered down',
    message:
      'Winter mode switched the hub off. Near the van, wake it over Bluetooth or switch its relays directly.',
  },
  starting: {
    title: 'The hub is starting',
    message: 'The relay board switched it on. This takes a minute or two.',
  },
}
