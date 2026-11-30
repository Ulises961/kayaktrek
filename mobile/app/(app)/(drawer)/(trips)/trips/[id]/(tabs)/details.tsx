import { useLocalSearchParams } from "expo-router"
import { ActivityIndicator, ScrollView } from "react-native"

import { daysBetween, formatDateRange } from "@shared/trips/format"

import { StartTripCard } from "@mobile/components/trips/start-trip-card"
import { TripControls } from "@mobile/components/trips/trip-controls"
import { Card, CardContent } from "@mobile/components/ui/card"
import { Row, Screen, Stack } from "@mobile/components/ui/layout"
import { SectionLabel } from "@mobile/components/ui/section-label"
import { Text } from "@mobile/components/ui/text"
import { useTripHeaderData } from "@mobile/lib/trips/trip-header-context"

// The trip's own page (M43): its dates and description, and, for the leader, what can be done
// to it. Web keeps these behind a ••• menu; on a phone a tab shows them without a menu to
// find. The same trip data as the header above, so starting the trip here moves its badge
// and opens the Live tab at once.
//
// What must be seen on every tab — the paused banner with Resume and Abort, and the "not sent
// yet" notice — is in the header, not here.
export default function TripDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { trip, isLeader, reload } = useTripHeaderData()

  if (!trip) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center">
        <ActivityIndicator testID="trip-details-loading" />
      </Screen>
    )
  }

  const days = trip.dateFrom && trip.dateTo ? daysBetween(trip.dateFrom, trip.dateTo) : null

  return (
    <Screen edges={["bottom"]}>
      <ScrollView contentContainerClassName="gap-4 p-4">
        <Card>
          <CardContent className="gap-3 pt-4">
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
          </CardContent>
        </Card>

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
