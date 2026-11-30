import type { ReactElement } from "react"

// Stand-in for @expo/ui's native Material date dialog (registered for every test in
// jest.setup.ts). It shows the props a field handed the dialog and has two buttons: one picks
// the day set with `willPick` (as the real dialog answers, midnight UTC), one dismisses.
// Only mounted while a field has it open, exactly as on the phone.
type DialogProps = {
  value: Date
  minimumDate?: Date
  maximumDate?: Date
  onValueChange?: (event: unknown, date: Date) => void
  onDismiss?: () => void
}

let nextPick = "2026-12-04"

/** The day the next "pick" press will answer with. */
export function willPick(iso: string) {
  nextPick = iso
}

export const DIALOG_ID = {
  dialog: "native-date-dialog",
  value: "picker-value",
  min: "picker-min",
  max: "picker-max",
  pick: "picker-pick",
  cancel: "picker-cancel",
} as const

export function DateTimePicker(props: DialogProps): ReactElement {
  // Resolved at render, not at import: react-native is still loading when jest builds the mock.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Pressable, Text, View } = require("react-native")
  return (
    <View testID={DIALOG_ID.dialog}>
      <Text testID={DIALOG_ID.value}>{props.value.toISOString()}</Text>
      <Text testID={DIALOG_ID.min}>{props.minimumDate?.toISOString() ?? "none"}</Text>
      <Text testID={DIALOG_ID.max}>{props.maximumDate?.toISOString() ?? "none"}</Text>
      <Pressable
        testID={DIALOG_ID.pick}
        onPress={() => props.onValueChange?.({}, new Date(`${nextPick}T00:00:00Z`))}
      />
      <Pressable testID={DIALOG_ID.cancel} onPress={() => props.onDismiss?.()} />
    </View>
  )
}
