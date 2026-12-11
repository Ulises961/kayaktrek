import { Stack as RouterStack, useLocalSearchParams } from "expo-router"
import { CarIcon, FileIcon, PlusIcon } from "lucide-react-native"
import { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, ScrollView } from "react-native"

import type { TravelDocument, TravelDocumentFields } from "@shared/dtos/travel-document"
import type { ShuttleVehicle, ShuttleVehicleFields } from "@shared/dtos/shuttle-vehicle"
import type { Trip } from "@shared/dtos/trip"

import { isOfflineError } from "@mobile/lib/api/client"
import { getSession } from "@mobile/lib/auth/session"
import {
  addShuttlePassenger,
  createShuttleVehicle,
  createTravelDocument,
  getShuttleVehicles,
  getTravelDocuments,
  removeShuttlePassenger,
} from "@mobile/lib/logistics/actions"
import { getTrip } from "@mobile/lib/trips/actions"
import { Button } from "@mobile/components/ui/button"
import { Card } from "@mobile/components/ui/card"
import { DocumentCard } from "@mobile/components/logistics/document-card"
import { DocumentAddForm } from "@mobile/components/logistics/document-form"
import { VehicleCard } from "@mobile/components/logistics/vehicle-card"
import { VehicleAddForm } from "@mobile/components/logistics/vehicle-form"
import { EmptyPanel } from "@mobile/components/ui/empty-panel"
import { Row, Screen, Stack } from "@mobile/components/ui/layout"
import { NeedsConnectionNotice, OfflineNotice } from "@mobile/components/ui/offline-notice"
import { CACHE_KEY, readCachedAt } from "@mobile/lib/db/cache-freshness"
import { loadLogisticsCache } from "@mobile/lib/db/logistics-cache"
import { loadOfflineCrew, type OfflineCrewMember } from "@mobile/lib/db/offline-float-plan"
import { SectionLabel } from "@mobile/components/ui/section-label"
import { Text } from "@mobile/components/ui/text"

const header = <RouterStack.Screen options={{ title: "Logistics" }} />

// Mobile port of frontend/components/trips/tabs/logistics-tab.tsx — travel documents
// and shuttle vehicles, matching the web `/trips/[id]/logistics` tab's own scope
// exactly (it doesn't render shore contact either; that's Float plan's job on both
// platforms). A document is an EditableCard (components/logistics/document-card.tsx): its
// link, notes and attached file are read on it, and edited, deleted and given a file in its form.
export default function LogisticsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [trip, setTrip] = useState<Trip | null>(null)
  const [documents, setDocuments] = useState<TravelDocument[] | null>(null)
  const [vehicles, setVehicles] = useState<ShuttleVehicle[] | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  // Offline, the sweep's cached copy (logistics-cache.ts), read-only: no
  // current user and no trip, so every membership-gated control below —
  // add, delete, join, leave — stays hidden. Passenger names come from the
  // crew the trip sync already stores, since the cached vehicles only carry
  // member ids.
  const [isShowingCache, setIsShowingCache] = useState(false)
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const [cachedCrew, setCachedCrew] = useState<OfflineCrewMember[]>([])

  const load = useCallback(async () => {
    setError(null)
    try {
      const [t, docs, vehs, session] = await Promise.all([
        getTrip(id),
        getTravelDocuments(id),
        getShuttleVehicles(id),
        getSession(),
      ])
      setTrip(t)
      setDocuments(docs)
      setVehicles(vehs)
      setCurrentUserId(session?.userId ?? null)
      setIsShowingCache(false)
    } catch (err) {
      const [cached, syncedAt, crew] = await Promise.all([
        loadLogisticsCache(id),
        readCachedAt(CACHE_KEY.tripLogistics(id)),
        loadOfflineCrew(id),
      ])
      // Synced and empty is an answer (no documents, no vehicles yet), so a
      // recorded sync time counts as a cache even with nothing in it.
      if (cached.documents.length > 0 || cached.vehicles.length > 0 || syncedAt !== null) {
        setDocuments(cached.documents)
        setVehicles(cached.vehicles)
        setCachedCrew(crew)
        setCachedAt(syncedAt)
        setCurrentUserId(null)
        setIsShowingCache(true)
        return
      }
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const travellers = trip?.travellers ?? []
  const leader = travellers.find((m) => m.role === "leader")
  const isLeader = !!currentUserId && !!leader && leader.user.id === currentUserId
  const currentMember = travellers.find((m) => m.user.id === currentUserId)
  const isMember = !!currentMember

  // ── Travel documents ──────────────────────────────────────────────────────
  const [docFormOpen, setDocFormOpen] = useState(false)
  const [docAddError, setDocAddError] = useState<string | null>(null)

  async function submitDocument(fields: TravelDocumentFields) {
    setBusyId("new-document")
    setDocAddError(null)
    try {
      const doc = await createTravelDocument(id, fields)
      setDocuments((prev) => (prev ? [...prev, doc] : [doc]))
      setDocFormOpen(false)
    } catch (err) {
      setDocAddError(err instanceof Error ? err.message : "Failed to add document.")
    } finally {
      setBusyId(null)
    }
  }

  function replaceDocument(changed: TravelDocument) {
    setDocuments((prev) => (prev ? prev.map((d) => (d.id === changed.id ? changed : d)) : prev))
  }

  function dropDocument(documentId: string) {
    setDocuments((prev) => (prev ? prev.filter((d) => d.id !== documentId) : prev))
  }

  // ── Shuttle vehicles ──────────────────────────────────────────────────────
  const [vehicleFormOpen, setVehicleFormOpen] = useState(false)
  const [vehicleAddError, setVehicleAddError] = useState<string | null>(null)

  async function submitVehicle(fields: ShuttleVehicleFields) {
    setBusyId("new-vehicle")
    setVehicleAddError(null)
    try {
      await createShuttleVehicle(id, fields)
      setVehicles(await getShuttleVehicles(id))
      setVehicleFormOpen(false)
    } catch (err) {
      setVehicleAddError(err instanceof Error ? err.message : "Failed to add vehicle.")
    } finally {
      setBusyId(null)
    }
  }

  async function reloadVehicles() {
    setVehicles(await getShuttleVehicles(id))
  }

  function dropVehicle(vehicleId: string) {
    setVehicles((prev) => (prev ? prev.filter((v) => v.id !== vehicleId) : prev))
  }

  async function joinVehicle(vehicleId: string) {
    if (!currentMember?.id) return
    setBusyId(vehicleId)
    try {
      await addShuttlePassenger(vehicleId, currentMember.id)
      const fresh = await getShuttleVehicles(id)
      setVehicles(fresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join vehicle.")
    } finally {
      setBusyId(null)
    }
  }

  async function leaveVehicle(vehicleId: string, memberId: string) {
    setBusyId(vehicleId)
    try {
      await removeShuttlePassenger(vehicleId, memberId)
      const fresh = await getShuttleVehicles(id)
      setVehicles(fresh)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to leave vehicle.")
    } finally {
      setBusyId(null)
    }
  }

  // Offline is the expected state at sea, not a fault: the banner says it, and
  // the raw network error stays out of the screen.
  const needsConnection = isOfflineError(error)
  const notice = (
    <NeedsConnectionNotice visible={needsConnection} onRetry={() => void load()}>
      Logistics needs a connection.
    </NeedsConnectionNotice>
  )

  if ((!trip && !isShowingCache) || documents === null || vehicles === null) {
    if (needsConnection) {
      return (
        <Screen edges={["bottom"]}>
          {header}
          {notice}
        </Screen>
      )
    }
    if (error) {
      return (
        <Screen edges={["bottom"]} className="items-center justify-center gap-4 p-6">
          {header}
          <Text className="text-center text-muted-foreground">{error}</Text>
        </Screen>
      )
    }
    return (
      <Screen edges={["bottom"]} className="items-center justify-center">
        {header}
        <ActivityIndicator />
      </Screen>
    )
  }

  const memberById = new Map<string | undefined, { user: { name?: string | null; surname?: string | null } }>(
    isShowingCache
      ? cachedCrew.map((m) => [m.id, m])
      : travellers.map((m) => [m.id, m]),
  )

  return (
    <Screen edges={["bottom"]}>
      {header}
      {notice}
      <OfflineNotice visible={isShowingCache} cachedAt={cachedAt} onRetry={() => void load()}>
        Adding and removing documents or vehicles, and joining a vehicle, need a connection.
      </OfflineNotice>
      <ScrollView contentContainerClassName="gap-5 p-4" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {error && !needsConnection && <Text className="text-center text-destructive">{error}</Text>}

        {/* Travel documents */}
        <Stack className="gap-3">
          <Row className="items-center justify-between">
            <SectionLabel>Travel documents ({documents.length})</SectionLabel>
            {isMember && (
              <Button
                variant="ghost"
                size="icon-sm"
                accessibilityLabel="Add travel document"
                onPress={() => setDocFormOpen((v) => !v)}
              >
                <PlusIcon size={16} />
              </Button>
            )}
          </Row>

          {docFormOpen && (
            <Card>
              <DocumentAddForm
                submitting={busyId === "new-document"}
                error={docAddError}
                onSubmit={(fields) => void submitDocument(fields)}
                onCancel={() => {
                  setDocFormOpen(false)
                  setDocAddError(null)
                }}
              />
            </Card>
          )}

          {documents.length === 0 ? (
            <EmptyPanel
              icon={FileIcon}
              title="No travel documents yet"
              description="Bookings, permits and insurance for this trip go here."
            />
          ) : (
            <Stack className="gap-2">
              {documents.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  document={doc}
                  online={!isShowingCache}
                  canManage={doc.ownerId === currentUserId || isLeader}
                  onChanged={replaceDocument}
                  onDeleted={dropDocument}
                />
              ))}
            </Stack>
          )}
        </Stack>

        {/* Shuttle */}
        <Stack className="gap-3">
          <Row className="items-center justify-between">
            <SectionLabel>Shuttle ({vehicles.length})</SectionLabel>
            {isMember && (
              <Button
                variant="ghost"
                size="icon-sm"
                accessibilityLabel="Add vehicle"
                onPress={() => setVehicleFormOpen((v) => !v)}
              >
                <PlusIcon size={16} />
              </Button>
            )}
          </Row>

          {vehicleFormOpen && (
            <Card>
              <VehicleAddForm
                submitting={busyId === "new-vehicle"}
                error={vehicleAddError}
                onSubmit={(fields) => void submitVehicle(fields)}
                onCancel={() => {
                  setVehicleFormOpen(false)
                  setVehicleAddError(null)
                }}
              />
            </Card>
          )}

          {vehicles.length === 0 ? (
            <EmptyPanel
              icon={CarIcon}
              title="No vehicles yet"
              description="Cars used for the shuttle appear here, with who drives and how many seats and boats each takes."
            />
          ) : (
            <Stack className="gap-2">
              {vehicles.map((vehicle) => {
                const canManage =
                  isLeader ||
                  (!!currentMember?.id && vehicle.arrangedById === currentMember.id)
                const alreadyIn = vehicle.passengers.some(
                  (p) => p.tripMemberId === currentMember?.id,
                )
                const isFull =
                  vehicle.seatsAvailable != null &&
                  vehicle.passengers.length >= vehicle.seatsAvailable
                const canJoin = !!(isMember && !alreadyIn && vehicle.id && currentMember?.id && !isFull)

                return (
                  <VehicleCard
                    key={vehicle.id}
                    vehicle={vehicle}
                    canManage={canManage}
                    online={!isShowingCache}
                    canJoin={canJoin}
                    busy={busyId === vehicle.id}
                    passengerName={(tripMemberId) => {
                      const member = memberById.get(tripMemberId)
                      return member ? [member.user.name, member.user.surname].filter(Boolean).join(" ") : "Member"
                    }}
                    canRemovePassenger={(tripMemberId) => tripMemberId === currentMember?.id || canManage}
                    onJoin={() => void joinVehicle(vehicle.id!)}
                    onLeave={(tripMemberId) => void leaveVehicle(vehicle.id!, tripMemberId)}
                    onSaved={reloadVehicles}
                    onDeleted={dropVehicle}
                  />
                )
              })}
            </Stack>
          )}
        </Stack>
      </ScrollView>
    </Screen>
  )
}
