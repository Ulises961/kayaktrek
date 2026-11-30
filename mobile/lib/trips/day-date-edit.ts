import { Alert } from "react-native"

import { formatDayDate } from "@shared/utils/date"

import { updateDayDate, updateTrip } from "./actions"

function confirmExtension(date: string): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Extend the trip?",
      `${formatDayDate(date)} is after the trip's end. The trip will now end on that day.`,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: "Extend trip", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    )
  })
}

// Dates one paddling day (M43 WP3). A date past the trip's end is allowed, but it moves the
// trip's end with it, so the leader is asked first and the trip is extended before the day is
// dated: if extending fails, nothing was dated against an end that still excludes it. Web
// offers the same way out as a button in its picker; the native dialog has no footer for one.
export async function saveDayDate({
  tripId,
  dayId,
  date,
  tripDateTo,
}: {
  tripId: string
  dayId: string
  date: string
  /** The trip's current end; null when it has none to extend. */
  tripDateTo: string | null
}): Promise<"saved" | "cancelled"> {
  if (tripDateTo && date > tripDateTo) {
    if (!(await confirmExtension(date))) return "cancelled"
    await updateTrip(tripId, { dateTo: date })
  }
  await updateDayDate(dayId, date)
  return "saved"
}
