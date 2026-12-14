import { TRIP_STATE } from "@shared/dtos/trip"

import { useQueuedChanges } from "../../lib/network/queued-changes"
import { TRIP_ACTION, type TripStatus, applyPendingTripChanges } from "../../lib/trips/pending-trip-changes"
import { confirmTripAction } from "../../lib/trips/trip-control-actions"
import { Button } from "../ui/button"
import { Row } from "../ui/layout"

// M9d WP5: the leader's routine changes to a trip under way — pause and finish — made on the
// phone with or without signal. Each goes through the queue and is sent at once when there is
// signal. The two things that must be seen on every tab live in the trip's header instead: the
// "not sent yet" notice and, while paused, Resume and Abort.
export function TripControls({ tripId, status }: { tripId: string; status: TripStatus }) {
  const { pending } = useQueuedChanges()
  const current = applyPendingTripChanges(tripId, status, pending)

  if (current.state !== TRIP_STATE.HAPPENING || current.isPaused) return null

  return (
    <Row className="flex-wrap gap-2">
      <Button variant="outline" onPress={() => confirmTripAction(tripId, TRIP_ACTION.PAUSE)} testID="trip-pause">
        Pause
      </Button>
      <Button variant="outline" onPress={() => confirmTripAction(tripId, TRIP_ACTION.FINISH)} testID="trip-finish">
        Finish
      </Button>
    </Row>
  )
}
