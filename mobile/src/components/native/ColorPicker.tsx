import { Button, Dialog } from 'heroui-native'
import { useState } from 'react'
import { View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import ColorPicker, { HueSlider, Panel1, Preview } from 'reanimated-color-picker'
import { radius } from '@/theme'
import type { NativeColorPickerProps } from './types'

/**
 * A colour wheel in a dialog: the dashboard's `<input type="color">` for the phone. A drag only
 * moves the draft; Done hands back one `#rrggbb`, so the caller sends one Command, not one per step.
 */
export function NativeColorPicker({
  title,
  isOpen,
  value,
  onDone,
  onCancel,
}: NativeColorPickerProps) {
  const [draft, setDraft] = useState(value)
  // Each opening starts from the current value (storing information from previous renders).
  const [wasOpen, setWasOpen] = useState(isOpen)
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen)
    if (isOpen) setDraft(value)
  }
  return (
    <Dialog isOpen={isOpen} onOpenChange={(open) => !open && onCancel()}>
      <Dialog.Portal>
        <Dialog.Overlay />
        {/* Swipe-to-dismiss would take the drags the wheel needs and close the dialog. */}
        <Dialog.Content isSwipeable={false}>
          <Dialog.Title className="mb-4">{title}</Dialog.Title>
          {/* The dialog may render outside the app's root gesture view (a native modal on Android).
              Its default style is `flex: 1`, which collapses in a dialog sized by its content and
              lets the picker spill over the buttons: size it by its children instead. */}
          <GestureHandlerRootView style={{ flexGrow: 0 }}>
            <ColorPicker
              value={draft}
              // A colour with no alpha is `#rrggbb`; slice in case the library adds one.
              onCompleteJS={({ hex }) => setDraft(hex.slice(0, 7))}
              style={{ gap: 16 }}
            >
              <Preview hideInitialColor style={{ borderRadius: radius.xl }} />
              <Panel1 boundedThumb style={{ borderRadius: radius.xl, height: 180 }} />
              <HueSlider boundedThumb style={{ borderRadius: radius.lg }} />
            </ColorPicker>
          </GestureHandlerRootView>
          <View className="mt-5 flex-row justify-end gap-3">
            <Button className="shrink-0" variant="ghost" size="sm" onPress={onCancel}>
              <Button.Label numberOfLines={1}>Cancel</Button.Label>
            </Button>
            <Button className="shrink-0" variant="primary" size="sm" onPress={() => onDone(draft)}>
              <Button.Label numberOfLines={1}>Done</Button.Label>
            </Button>
          </View>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  )
}
