import { Alert } from "react-native"

import { formatDayDate } from "@shared/utils/date"

import { MUTATION_ENTITY, MUTATION_OPERATION, enqueueMutation } from "../db/mutation-queue"
import { requestPush } from "../db/push-pending"
import { TRIP_ACTION, type TripAction, nextDay } from "./pending-trip-changes"

const CONFIRMATIONS: Record<TripAction, { title: string; message: string; button: string }> = {
  [TRIP_ACTION.PAUSE]: {
    title: "Pause the trip?",
    message: "For a storm day or an injury wait. Resume when you set off again.",
    button: "Pause",
  },
  [TRIP_ACTION.RESUME]: {
    title: "Resume the trip?",
    message: "The remaining days move on by the time you were paused.",
    button: "Resume",
  },
  [TRIP_ACTION.ABORT]: {
    title: "Abort the trip?",
    message: "It ends here, recorded as interrupted. This can't be undone.",
    button: "Abort",
  },
  [TRIP_ACTION.FINISH]: {
    title: "Finish the trip?",
    message: "Mark the trip as done. This can't be undone.",
    button: "Finish",
  },
}

// M9d WP5: the leader's changes to a trip under way go through the queue and are sent at
// once when there is signal. Both the Details tab's controls and the header's paused banner
// run them, so the confirmations and the queueing live here, once.
async function queue(tripId: string, payload: Record<string, unknown>) {
  await enqueueMutation({
    entityType: MUTATION_ENTITY.TRIP,
    operation: MUTATION_OPERATION.UPDATE,
    entityId: tripId,
    payload,
  })
  requestPush()
}

export function confirmTripAction(tripId: string, action: TripAction) {
  const { title, message, button } = CONFIRMATIONS[action]
  const destructive = action === TRIP_ACTION.ABORT || action === TRIP_ACTION.FINISH
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: button, style: destructive ? "destructive" : "default", onPress: () => queue(tripId, { action }) },
  ])
}

export function confirmTripExtend(tripId: string, dateTo: string) {
  const newEnd = nextDay(dateTo)
  // Only the end date moves: a day on the route is added on web.
  Alert.alert("Extend the trip by a day?", `It will end on ${formatDayDate(newEnd)}. No day is added to the route.`, [
    { text: "Cancel", style: "cancel" },
    { text: "Extend trip", onPress: () => queue(tripId, { dateTo: newEnd }) },
  ])
}
