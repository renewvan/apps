import { BottomSheet } from 'heroui-native'
import { View } from 'react-native'
import type { NativeSheetProps } from './types'

/** A bottom sheet with a title, a message and a row of buttons (the YouTube "You're offline" shape). */
export function NativeSheet({ isOpen, onClose, title, message, children }: NativeSheetProps) {
  return (
    <BottomSheet isOpen={isOpen} onOpenChange={(open) => (open ? undefined : onClose())}>
      <BottomSheet.Portal>
        <BottomSheet.Overlay />
        <BottomSheet.Content>
          <View className="mb-5 gap-1.5">
            <BottomSheet.Title>{title}</BottomSheet.Title>
            <BottomSheet.Description>{message}</BottomSheet.Description>
          </View>
          <View className="flex-row flex-wrap justify-end gap-3">{children}</View>
        </BottomSheet.Content>
      </BottomSheet.Portal>
    </BottomSheet>
  )
}
