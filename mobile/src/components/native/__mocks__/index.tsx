import { Pressable, Switch, Text, TextInput, View } from 'react-native'
import type {
  NativeButtonProps,
  NativeColorPickerProps,
  NativeSheetProps,
  NativeSwitchProps,
  NativeTextFieldProps,
  SegmentedProps,
} from '@/components/native/types'

// Plain React Native stand-ins for the form controls, for a test's `jest.mock('@/components/native')`:
// HeroUI Native ships ES modules and needs the native styling Jest does not have. Each keeps the
// role, label and disabled state a test asks for. `confirm` records the prompt: a test reads its
// options and calls `onConfirm` as the tap on the confirming button would.

export const confirm = jest.fn()

export function ConfirmHost() {
  return null
}

// The colour picker as its two buttons: Done picks `#123abc`, as a drag to that colour would.
export function NativeColorPicker({ isOpen, onDone, onCancel }: NativeColorPickerProps) {
  if (!isOpen) return null
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Done"
        onPress={() => onDone('#123abc')}
      />
    </View>
  )
}

export function NativeSheet({ isOpen, title, message, children }: NativeSheetProps) {
  if (!isOpen) return null
  return (
    <View>
      <Text>{title}</Text>
      <Text>{message}</Text>
      {children}
    </View>
  )
}

export function NativeButton({
  label,
  accessibilityLabel = label,
  onPress,
  disabled,
}: NativeButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
    >
      <Text>{label}</Text>
    </Pressable>
  )
}

export function NativeSwitch({ value, onChange, disabled, label }: NativeSwitchProps) {
  return (
    <Switch accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onChange} />
  )
}

export function Segmented<T extends string>({ label, options, disabled }: SegmentedProps<T>) {
  return (
    <View accessible accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((option) => (
        <Pressable
          key={option.key}
          accessibilityRole="radio"
          accessibilityState={{ disabled: Boolean(disabled) }}
        >
          <Text>{option.label}</Text>
        </Pressable>
      ))}
    </View>
  )
}

export function NativeTextField({
  label,
  defaultValue,
  onChangeText,
  onSubmit,
  onBlur,
}: NativeTextFieldProps) {
  return (
    <TextInput
      accessibilityLabel={label}
      defaultValue={defaultValue}
      onChangeText={onChangeText}
      onSubmitEditing={onSubmit}
      onBlur={onBlur}
    />
  )
}

export function NativeSlider() {
  return null
}
