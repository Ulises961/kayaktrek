import { ChevronLeftIcon } from "lucide-react-native"
import type { ReactNode } from "react"
import { Pressable } from "react-native"

import { DIFFICULTY_LABELS } from "@shared/dtos/difficulty"
import { TRIP_STATE } from "@shared/dtos/trip"
import { palette } from "@shared/tokens"
import { tripDayLabel } from "@shared/trips/format"

import { describeChange, useQueuedChanges } from "../../lib/network/queued-changes"
import {
  TRIP_ACTION,
  applyPendingTripChanges,
  pendingTripChanges,
} from "../../lib/trips/pending-trip-changes"
import { confirmTripAction } from "../../lib/trips/trip-control-actions"
import type { TripHeaderView } from "../../lib/trips/use-trip-header"
import { Button } from "../ui/button"
import { Row, Stack } from "../ui/layout"
import { StateBadge } from "../ui/state-badge"
import { Text } from "../ui/text"

type TripHeaderProps = {
  tripId: string
  trip: TripHeaderView
  /** Today's ISO date, passed in so the label is the same wherever it is rendered. */
  today: string
  /** Title row only: the itinerary tab hands the rest of the height to its map. */
  compact: boolean
  /** The paused banner offers Resume and Abort to the leader only. */
  isLeader: boolean
  onBack: () => void
  /** A control the tab in front wants beside the title, such as the itinerary's Edit button. */
  trailing?: ReactNode
}

// Who the trip is and where it stands, over every tab (M43). What can be done to the trip is
// the Details tab's, so the title row has room for the state, and the two things that must be
// seen whichever tab is open sit here: that the trip is paused (with Resume and Abort at hand)
// and that a change is recorded on this phone but not sent yet.
export function TripHeader({ tripId, trip, today, compact, isLeader, onBack, trailing }: TripHeaderProps) {
  const { pending } = useQueuedChanges()
  const unsent = pendingTripChanges(tripId, pending)

  // A pause made on this phone counts as soon as it is queued, the same as on the Details tab.
  const current = applyPendingTripChanges(
    tripId,
    { state: trip.state, isPaused: trip.isPaused, dateTo: trip.dateTo },
    pending,
  )
  const paused = current.state === TRIP_STATE.HAPPENING && current.isPaused
  const dayLabel = tripDayLabel(trip, today)

  return (
    <Stack className="gap-1 border-b border-border bg-background px-2 pb-2">
      <Row className="items-center gap-1">
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Back to trips"
          hitSlop={8}
          className="h-11 w-9 items-center justify-center"
          testID="trip-back"
        >
          <ChevronLeftIcon size={22} color={palette.ocean700} />
        </Pressable>
        <Text className="shrink text-lg font-semibold" numberOfLines={1}>
          {trip.destination ?? "Untitled trip"}
        </Text>
        {trip.state && <StateBadge state={trip.state} className="shrink-0" />}
        {!compact && trip.difficulty && (
          <Text className="shrink-0 rounded-[3px] border border-border px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.06em] text-muted-foreground">
            {DIFFICULTY_LABELS[trip.difficulty]}
          </Text>
        )}
        <Row className="flex-1 items-center justify-end">{trailing}</Row>
      </Row>

      {!compact && !paused && dayLabel && (
        <Row className="items-center px-2">
          <Text className="text-xs font-medium">{dayLabel}</Text>
        </Row>
      )}

      {paused && (
        <Stack className="mx-2 gap-2 rounded-lg border border-border bg-muted p-2" testID="trip-paused-banner">
          <Text className="text-sm font-medium">{trip.isPaused && trip.pausedAt && dayLabel ? dayLabel : "Trip paused"}</Text>
          {isLeader && (
            <Row className="gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onPress={() => confirmTripAction(tripId, TRIP_ACTION.RESUME)}
                testID="trip-resume"
              >
                Resume
              </Button>
              <Button
                variant="destructive"
                className="flex-1"
                onPress={() => confirmTripAction(tripId, TRIP_ACTION.ABORT)}
                testID="trip-abort"
              >
                Abort
              </Button>
            </Row>
          )}
        </Stack>
      )}

      {/* A safety message, so it stays on every tab: until the server has the change it still
          expects the old plan, and the shore contact's missed-checkpoint alert runs off that
          plan. */}
      {unsent.length > 0 && (
        <Stack className="mx-2 gap-0.5 rounded-lg bg-sunset-100 p-2" testID="trip-unsent-banner">
          <Text className="text-xs font-medium text-sunset-600">
            {`Not sent yet: ${unsent.map(describeChange).join(", ")}.`}
          </Text>
          <Text className="text-xs text-sunset-600">
            A missed checkpoint can still alert your shore contact until it is sent.
          </Text>
        </Stack>
      )}
    </Stack>
  )
}
