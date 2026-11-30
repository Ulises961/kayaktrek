import { DateTimePicker } from "@expo/ui/community/datetime-picker"
import { CalendarIcon } from "lucide-react-native"
import { useState } from "react"
import { Pressable } from "react-native"

import { palette } from "@shared/tokens"
import { formatDayDate, todayIso } from "@shared/utils/date"

import { cn } from "../../lib/cn"
import { isoToPickerDate, pickerDateToIso } from "../../lib/dates/picker-date"
import { Text } from "./text"

type DateFieldProps = {
  /** The chosen day as `YYYY-MM-DD`, or null when there is none yet. */
  value: string | null
  onChange: (iso: string) => void
  /** Earliest and latest day the dialog lets through (`YYYY-MM-DD`). */
  min?: string
  max?: string
  placeholder?: string
  disabled?: boolean
  accessibilityLabel?: string
  className?: string
  testID?: string
}

// A day chosen from the phone's own calendar dialog instead of typed as YYYY-MM-DD. The dialog
// floats over the screen (Material's date picker, from @expo/ui) and is only mounted while it
// is open: on Android it opens as it mounts and must be unmounted once it answers.
export function DateField({
  value,
  onChange,
  min,
  max,
  placeholder = "Choose a date",
  disabled = false,
  accessibilityLabel,
  className,
  testID,
}: DateFieldProps) {
  const [open, setOpen] = useState(false)

  // With no day yet, open on the earliest allowed one (the suggestion web highlights), else today.
  const opensOn = value ?? min ?? todayIso()

  return (
    <>
      <Pressable
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? (value ? `Date, ${formatDayDate(value)}` : placeholder)}
        accessibilityState={{ disabled }}
        className={cn(
          "h-14 flex-row items-center gap-2 rounded-md border border-input px-4",
          disabled && "opacity-50",
          className,
        )}
        testID={testID}
      >
        <CalendarIcon size={16} color={palette.ocean500} />
        <Text className={cn("text-base", !value && "text-muted-foreground")}>
          {value ? formatDayDate(value) : placeholder}
        </Text>
      </Pressable>
      {open && (
        <DatePickerDialog
          value={opensOn}
          min={min}
          max={max}
          onPick={(iso) => {
            setOpen(false)
            onChange(iso)
          }}
          onDismiss={() => setOpen(false)}
        />
      )}
    </>
  )
}

// The dialog on its own, for a caller with its own control to open it from (the day rail's
// date line). Mount it to open it and unmount it in `onPick` and `onDismiss`.
export function DatePickerDialog({
  value,
  min,
  max,
  onPick,
  onDismiss,
}: {
  /** The day the dialog opens on, `YYYY-MM-DD`. */
  value: string
  min?: string
  max?: string
  onPick: (iso: string) => void
  onDismiss: () => void
}) {
  return (
    <DateTimePicker
      value={isoToPickerDate(value)}
      minimumDate={min ? isoToPickerDate(min) : undefined}
      maximumDate={max ? isoToPickerDate(max) : undefined}
      onValueChange={(_event, date) => onPick(pickerDateToIso(date))}
      onDismiss={onDismiss}
    />
  )
}
