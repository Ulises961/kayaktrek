import { useLocalSearchParams } from "expo-router"
import { PencilIcon } from "lucide-react-native"
import { useState } from "react"
import { ActivityIndicator, ScrollView } from "react-native"
import { ZodError } from "zod"

import { TRIP_STATE, type TripFields } from "@shared/dtos/trip"
import { palette } from "@shared/tokens"
import { daysBetween, formatDateRange } from "@shared/trips/format"

import { StartTripCard } from "@mobile/components/trips/start-trip-card"
import { TripControls } from "@mobile/components/trips/trip-controls"
import { TripForm } from "@mobile/components/trips/trip-form"
import { Button } from "@mobile/components/ui/button"
import { Card, CardContent } from "@mobile/components/ui/card"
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
// The leader's pencil turns the card into the trip form in place (M43 WP3): where, when and a
// note. It needs a connection, as the server owns the dates the weather and the shore
// contact's alerts hang off; the offline queue takes only an extension while under way.
//
// What must be seen on every tab — the paused banner with Resume and Abort, and the "not sent
// yet" notice — is in the header, not here.
export default function TripDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { trip, isLeader, isOffline, reload } = useTripHeaderData()
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
    setSaving(true)
    setError(null)
    try {
      await updateTrip(id, fields)
      await reload()
      setEditing(false)
    } catch (err) {
      if (err instanceof ZodError) {
        setError(err.issues[0]?.message ?? "Check the trip's details.")
      } else {
        setError(err instanceof Error ? err.message : "Couldn't save the trip.")
      }
    } finally {
      setSaving(false)
    }
  }

  function cancel() {
    setEditing(false)
    setError(null)
  }

  return (
    <Screen edges={["bottom"]}>
      <ScrollView contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled">
        <Card>
          <CardContent className="gap-3 pt-4">
            {editing ? (
              <TripForm
                submitLabel="Save"
                submitting={saving}
                error={error}
                onSubmit={(fields) => void save(fields)}
                onCancel={cancel}
                initial={{
                  destination: trip.destination ?? undefined,
                  description: trip.description ?? undefined,
                  dateFrom: trip.dateFrom ?? undefined,
                  dateTo: trip.dateTo ?? undefined,
                }}
              />
            ) : (
              <>
                <Row className="items-start justify-between">
                  <Stack className="min-w-0 flex-1 gap-1">
                    <SectionLabel>Dates</SectionLabel>
                    <Row className="flex-wrap items-baseline gap-x-2">
                      <Text className="text-base">{formatDateRange(trip.dateFrom, trip.dateTo)}</Text>
                      {days !== null && (
                        <Text className="text-sm text-muted-foreground tabular-nums">{`${days} days`}</Text>
                      )}
                    </Row>
                  </Stack>
                  {canEdit && !isOffline && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onPress={() => setEditing(true)}
                      accessibilityLabel="Edit trip"
                      icon={<PencilIcon size={16} color={palette.ocean700} />}
                      testID="trip-edit"
                    />
                  )}
                </Row>
                {trip.description && (
                  <Stack className="gap-1">
                    <SectionLabel>Description</SectionLabel>
                    <Text className="text-base">{trip.description}</Text>
                  </Stack>
                )}
                {canEdit && isOffline && (
                  <Text className="text-xs text-muted-foreground">Editing the trip needs a connection.</Text>
                )}
              </>
            )}
          </CardContent>
        </Card>

        {isLeader && !editing && (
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
