import { useLocalSearchParams } from "expo-router"
import { ActivityIndicator, ScrollView } from "react-native"

import { TRIP_STATE, type TripFields } from "@shared/dtos/trip"
import { daysBetween, formatDateRange } from "@shared/trips/format"

import { StartTripCard } from "@mobile/components/trips/start-trip-card"
import { TripControls } from "@mobile/components/trips/trip-controls"
import { TripEditFields } from "@mobile/components/trips/trip-form"
import { EditableCard } from "@mobile/components/ui/editable-card"
import { Row, Screen, Stack } from "@mobile/components/ui/layout"
import { SectionLabel } from "@mobile/components/ui/section-label"
import { Text } from "@mobile/components/ui/text"
import { updateTrip } from "@mobile/lib/trips/actions"
import { useTripHeaderData } from "@mobile/lib/trips/trip-header-context"

// The trip's own page (M43): its dates and description, and, for the leader, what can be done
// to it. Web keeps these behind a ••• menu; on a phone a tab shows them without a menu to
// find. The same trip data as the header above, so starting the trip here moves its badge
// and opens the Live tab at once.
//
// The trip's card is an EditableCard (M43 WP3): the leader's pencil turns it into the trip form
// in place, with where, when and a note. It needs a connection, as the server owns the dates the
// weather and the shore contact's alerts hang off; the offline queue takes only an extension
// while under way.
//
// What must be seen on every tab — the paused banner with Resume and Abort, and the "not sent
// yet" notice — is in the header, not here.
export default function TripDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { trip, isLeader, isOffline, reload } = useTripHeaderData()

  if (!trip) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center">
        <ActivityIndicator testID="trip-details-loading" />
      </Screen>
    )
  }

  const days = trip.dateFrom && trip.dateTo ? daysBetween(trip.dateFrom, trip.dateTo) : null
  // The same window as editing the route: while the trip is planned or under way.
  const canEdit = isLeader && (trip.state === TRIP_STATE.BUILDING || trip.state === TRIP_STATE.HAPPENING)

  async function save(fields: TripFields) {
    await updateTrip(id, fields)
    await reload()
  }

  return (
    <Screen edges={["bottom"]}>
      <ScrollView contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled">
        <EditableCard
          testID="trip"
          title="Trip details"
          editLabel="Edit trip"
          canEdit={canEdit}
          editBlockedNote={isOffline ? "Editing the trip needs a connection." : undefined}
          form={
            <TripEditFields
              onSave={save}
              initial={{
                destination: trip.destination ?? undefined,
                description: trip.description ?? undefined,
                dateFrom: trip.dateFrom ?? undefined,
                dateTo: trip.dateTo ?? undefined,
              }}
            />
          }
        >
          <Stack className="gap-1">
            <SectionLabel>Dates</SectionLabel>
            <Row className="flex-wrap items-baseline gap-x-2">
              <Text className="text-base">{formatDateRange(trip.dateFrom, trip.dateTo)}</Text>
              {days !== null && <Text className="text-sm text-muted-foreground tabular-nums">{`${days} days`}</Text>}
            </Row>
          </Stack>
          {trip.description && (
            <Stack className="gap-1">
              <SectionLabel>Description</SectionLabel>
              <Text className="text-base">{trip.description}</Text>
            </Stack>
          )}
        </EditableCard>

        {isLeader && (
          <>
            <StartTripCard tripId={id} state={trip.state} onStarted={() => void reload()} />
            <TripControls
              tripId={id}
              status={{ state: trip.state, isPaused: trip.isPaused, dateTo: trip.dateTo }}
            />
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
