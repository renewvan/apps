import type { ReactNode } from 'react'

// Props of the app's form controls (`index.tsx`, drawn by HeroUI Native).

export interface NativeSwitchProps {
  value: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
  /** Read by screen readers; the switch itself shows no text. */
  label: string
}

export interface SegmentedProps<T extends string> {
  options: readonly { key: T; label: string }[]
  /** `undefined` selects nothing: an unknown state. */
  selected: T | undefined
  onSelect: (key: T) => void
  disabled?: boolean
  label: string
  /**
   * `control` (default) keeps each segment 44 pt tall, a thumb's target for a switch like a
   * relay's Off | On. `navigation` takes HeroUI's own height, for sub-tabs that pick a page.
   */
  size?: 'control' | 'navigation'
}

export interface NativeButtonProps {
  label: string
  /** Spoken instead of `label` when the visible text is too short to say what the button does. */
  accessibilityLabel?: string
  onPress: () => void
  disabled?: boolean
  variant?: 'filled' | 'danger' | 'outlined' | 'text'
}

export interface NativeSheetProps {
  isOpen: boolean
  /** A swipe down, a tap outside or Back. */
  onClose: () => void
  title: string
  message: string
  /** The buttons, in a row at the bottom. */
  children: ReactNode
}

export interface NativeTextFieldProps {
  label: string
  /** The field owns its text; this is only what it starts with. */
  defaultValue?: string
  onChangeText: (text: string) => void
  secure?: boolean
  /** Shown under the field, which is then drawn as invalid. */
  error?: string | null
  keyboard?: 'text' | 'uri' | 'password'
  autoFocus?: boolean
  onSubmit?: () => void
  /** Leaving the field: where a field that saves without a button commits what was typed. */
  onBlur?: () => void
}

export interface NativeSliderProps {
  label: string
  value: number
  min: number
  max: number
  disabled?: boolean
  /** Called while the thumb moves, for a readout that follows the finger. */
  onChange?: (value: number) => void
  /** Called once, when the thumb is let go: the moment to send a command. */
  onCommit: (value: number) => void
}

export interface NativeColorPickerProps {
  title: string
  isOpen: boolean
  /** `#rrggbb` the picker opens on. */
  value: string
  /** Called once with the chosen `#rrggbb`; the caller closes the picker. */
  onDone: (color: string) => void
  onCancel: () => void
}
