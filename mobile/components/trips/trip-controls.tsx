import { TRIP_STATE } from "@shared/dtos/trip"

import { useQueuedChanges } from "../../lib/network/queued-changes"
import { TRIP_ACTION, type TripStatus, applyPendingTripChanges } from "../../lib/trips/pending-trip-changes"
import { confirmTripAction, confirmTripExtend } from "../../lib/trips/trip-control-actions"
import { Button } from "../ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card"
import { Row } from "../ui/layout"

// M9d WP5: the leader's routine changes to a trip under way — pause, finish, one more day —
// made on the phone with or without signal. Each goes through the queue and is sent at once
// when there is signal. The two things that must be seen on every tab live in the trip's
// header instead: the "not sent yet" notice and, while paused, Resume and Abort.
export function TripControls({ tripId, status }: { tripId: string; status: TripStatus }) {
  const { pending } = useQueuedChanges()
  const current = applyPendingTripChanges(tripId, status, pending)

  if (current.state !== TRIP_STATE.HAPPENING) return null

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Trip under way</CardTitle>
      </CardHeader>
      <CardContent className="gap-3">
        <Row className="flex-wrap gap-2">
          {!current.isPaused && (
            <>
              <Button variant="outline" onPress={() => confirmTripAction(tripId, TRIP_ACTION.PAUSE)} testID="trip-pause">
                Pause
              </Button>
              <Button variant="outline" onPress={() => confirmTripAction(tripId, TRIP_ACTION.FINISH)} testID="trip-finish">
                Finish
              </Button>
            </>
          )}
          {current.dateTo && (
            <Button
              variant="outline"
              onPress={() => confirmTripExtend(tripId, current.dateTo as string)}
              testID="trip-extend"
            >
              Add a day
            </Button>
          )}
        </Row>
      </CardContent>
    </Card>
  )
}
