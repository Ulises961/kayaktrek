import { Alert } from "react-native"

import type { Day } from "@shared/dtos/day"
import { todayIso } from "@shared/utils/date"

import { dayDateBounds } from "../../lib/trips/day-date-bounds"
import { saveDayDate } from "../../lib/trips/day-date-edit"
import { DatePickerDialog } from "../ui/date-field"

// Dates one paddling day from the calendar dialog (M43 WP3), opened from the day rail's date
// line while the route is being edited. The dialog greys out what would put the days out of
// order; nothing caps it at the trip's end, because a later date extends the trip (see
// saveDayDate). Renders nothing until a day is chosen.
export function DayDateEditor({
  tripId,
  days,
  dayId,
  tripDateFrom,
  tripDateTo,
  onClose,
  onSaved,
}: {
  tripId: string
  days: Day[]
  /** The day being dated, or null when no dialog is wanted. */
  dayId: string | null
  tripDateFrom: string | null
  tripDateTo: string | null
  onClose: () => void
  /** The day was dated (and the trip extended if it had to be): reload what is on screen. */
  onSaved: () => void
}) {
  const day = dayId ? days.find((candidate) => candidate.id === dayId) : undefined
  if (!dayId || !day) return null

  const { min, max } = dayDateBounds(days, dayId, tripDateFrom)

  async function pick(date: string) {
    try {
      const result = await saveDayDate({ tripId, dayId: dayId as string, date, tripDateTo })
      onClose()
      if (result === "saved") onSaved()
    } catch (err) {
      onClose()
      Alert.alert("Couldn't save the date", err instanceof Error ? err.message : "Please try again.")
    }
  }

  return (
    <DatePickerDialog
      value={day.date ?? min ?? tripDateFrom ?? todayIso()}
      min={min}
      max={max}
      onPick={(date) => void pick(date)}
      onDismiss={onClose}
    />
  )
}
