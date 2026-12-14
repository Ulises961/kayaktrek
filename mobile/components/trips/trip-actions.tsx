import { TRIP_STATE } from "@shared/dtos/trip"

import { useQueuedChanges } from "../../lib/network/queued-changes"
import { type TripStatus, applyPendingTripChanges } from "../../lib/trips/pending-trip-changes"
import { CloseDayAction } from "../live/close-day-action"
import { Stack } from "../ui/layout"
import { Text } from "../ui/text"
import { StartTripAction } from "./start-trip-action"
import { TripControls } from "./trip-controls"

// What the leader can do to the trip, set apart inside its card: framed like a danger zone, in the
// action colour. Nothing at all once the trip is over, rather than an empty frame.
export function TripActions({
  tripId,
  status,
  onStarted,
}: {
  tripId: string
  status: TripStatus
  onStarted: () => void
}) {
  const { pending } = useQueuedChanges()
  const { state } = applyPendingTripChanges(tripId, status, pending)

  if (state !== TRIP_STATE.BUILDING && state !== TRIP_STATE.HAPPENING) return null

  return (
    <Stack className="mt-2 gap-3 rounded-lg border border-primary/30 p-4" testID="trip-action-zone">
      <Text className="text-sm font-medium text-primary">Trip actions</Text>
      {state === TRIP_STATE.BUILDING ? (
        <StartTripAction tripId={tripId} state={state} onStarted={onStarted} />
      ) : (
        <>
          <TripControls tripId={tripId} status={status} />
          <CloseDayAction tripId={tripId} />
        </>
      )}
    </Stack>
  )
}
