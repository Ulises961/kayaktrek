import { Link, Stack as RouterStack, useFocusEffect, useLocalSearchParams } from "expo-router"
import { PackageCheckIcon, PackageIcon } from "lucide-react-native"
import { useCallback, useRef, useState } from "react"
import { Alert, ScrollView } from "react-native"

import type { GearType } from "@shared/dtos/gear-type"
import type { Item } from "@shared/dtos/item"
import type { ItemCategory } from "@shared/dtos/item-category"
import type { TripRequirement } from "@shared/dtos/inventory"
import type { PersonalPackingItem } from "@shared/dtos/personal-packing"
import {
  COVER_CAUTION,
  coverCandidates,
  coverCautions,
  type CoverCaution,
  isDocumentRequirement,
} from "@shared/inventory/cover"
import { bucketByCategory, gearTypeNoun } from "@shared/inventory/format"
import { palette } from "@shared/tokens"

import { AddRequirementForm } from "@mobile/components/inventory/add-requirement-form"
import { CategoryFilter } from "@mobile/components/inventory/category-filter"
import { SetRequirementType } from "@mobile/components/inventory/set-requirement-type"
import { Badge } from "@mobile/components/ui/badge"
import { Button } from "@mobile/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@mobile/components/ui/card"
import { CenteredSpinner } from "@mobile/components/ui/centered-spinner"
import { Chip } from "@mobile/components/ui/chip"
import { EmptyPanel } from "@mobile/components/ui/empty-panel"
import { Row, Screen, Stack } from "@mobile/components/ui/layout"
import { OfflineNotice } from "@mobile/components/ui/offline-notice"
import { SectionLabel } from "@mobile/components/ui/section-label"
import { Text } from "@mobile/components/ui/text"
import { getSession } from "@mobile/lib/auth/session"
import { type GearCardData, loadGearCache, saveGearCache } from "@mobile/lib/db/gear-cache"
import { loadKitCache, saveKitCache } from "@mobile/lib/db/kit-cache"
import { loadRequirementsCache, saveRequirementsCache } from "@mobile/lib/db/requirements-cache"
import { CACHE_KEY } from "@mobile/lib/db/cache-freshness"
import { MUTATION_ENTITY, MUTATION_OPERATION } from "@mobile/lib/db/mutation-queue"
import { useLiveCache } from "@mobile/lib/db/use-live-cache"
import { useTripChanges } from "@mobile/lib/live/use-trip-changes"
import {
  queueContribution,
  queuePackingAdd,
  queuePackingRemove,
  queuePackingToggle,
} from "@mobile/lib/inventory/offline-inventory"
import { useIsOffline } from "@mobile/lib/network/use-is-offline"
import { useQueuedChanges } from "@mobile/lib/network/queued-changes"
import {
  addRequirement,
  contributeItem,
  getGearTypes,
  getItemCategories,
  getMyItems,
  removeRequirement,
  setRequirementGearType,
  unclaimRequirement,
} from "@mobile/lib/inventory/actions"
import {
  addPackingItem,
  getPackingItems,
  removePackingItem,
  togglePackingItem,
} from "@mobile/lib/inventory/personal-packing-actions"
import { getTrip } from "@mobile/lib/trips/actions"

const header = <RouterStack.Screen options={{ title: "Inventory" }} />

// Wire names (TripChange.t) of everything this screen shows.
const INVENTORY_CHANGE_TABLES = [
  "inventory",
  "trip_requirement",
  "requirement_contribution",
  "personal_packing_item",
  "trip_member",
]

type Tab = "group" | "kit"

// Cached gear rebuilt into the `Item` shape the live fetch returns, so Cover's shared helper
// (`@shared/inventory/cover`) reads both sources the same way.
function cachedGearToItem(gear: GearCardData): Item {
  return {
    id: gear.id,
    name: gear.name,
    status: gear.status as Item["status"],
    defaultPack: gear.defaultPack,
    gearType: gear.gearType,
  }
}

function cautionText(caution: CoverCaution, item: Item): string {
  if (caution === COVER_CAUTION.ON_MY_KIT) return "It is on your own kit for this trip."
  return `It is the only ${gearTypeNoun(item.gearType?.name ?? "item")} you own.`
}

// Sovereignty rule (M6b): you may remove only what you proposed, and act only on
// your own contribution — no leader-override branch, mirroring the backend exactly.
export default function InventoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const [tab, setTab] = useState<Tab>("group")
  const [userId, setUserId] = useState<string | null>(null)

  const [inventoryId, setInventoryId] = useState<string | null>(null)

  // A requirement stores its category as a slug; these name the groups. They only label, so a failed fetch leaves them empty and costs the headings, not the checklist.
  // The ref is what the cache save reads, since it runs before the next render.
  const [categories, setCategories] = useState<ItemCategory[]>([])
  const categoriesRef = useRef<ItemCategory[]>([])
  // What a requirement can need (M44). Naming one takes a connection, so these are not cached.
  const [gearTypes, setGearTypes] = useState<GearType[]>([])
  const [coveringId, setCoveringId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [activeCategories, setActiveCategories] = useState<string[]>([])

  // Live-first, cache-fallback for the "Group" tab's requirement checklist —
  // same wholesale-replace shape as logs/buddies (M9c WP6), extracted into
  // useLiveCache. Only name/status survive offline (see requirements-cache.ts's
  // RequirementCardData); who's covering what, and every mutation
  // (add/remove/cover/withdraw), need a connection regardless, so `isOffline`
  // disables them below. inventoryId/userId are set as a side effect of
  // fetchLive and simply keep their last value offline, same as logs.tsx's
  // stats/requests.
  //
  const requirementsCache = useLiveCache<TripRequirement[]>({
    fetchLive: async () => {
      const [session, trip, fetchedCategories, fetchedGearTypes] = await Promise.all([
        getSession(),
        getTrip(id),
        getItemCategories().catch(() => []),
        getGearTypes().catch(() => []),
      ])
      setUserId(session?.userId ?? null)
      setInventoryId(trip.inventory?.id ?? null)
      categoriesRef.current = fetchedCategories
      setCategories(fetchedCategories)
      setGearTypes(fetchedGearTypes)
      return trip.inventory?.requirements ?? []
    },
    loadCache: async () => {
      const session = await getSession()
      setUserId(session?.userId ?? null)
      const cached = await loadRequirementsCache(id)
      // The cache saved each heading's name, so the groups need no category list offline.
      return cached.map((r) => ({
        id: r.id,
        name: r.name,
        status: r.status as never,
        category: r.category,
        gearType: r.gearType,
      }))
    },
    saveCache: (reqs) => saveRequirementsCache(id, reqs, categoriesRef.current),
    // Synced and empty is an answer — nothing needed yet — not a missing cache.
    isCacheEmpty: (reqs, cachedAt) => reqs.length === 0 && cachedAt === null,
    cacheKey: CACHE_KEY.tripRequirements(id),
  })
  const requirements = requirementsCache.data
  const error = requirementsCache.error
  // Two different facts, same split as the Gear screen. Each cache's
  // `isOffline` says the data on screen came from the cache and drives its
  // notice; the device's connectivity says whether acting on it can work.
  // Only the first used to disable anything, so a screen opened with signal
  // kept every action live after airplane mode went on.
  const isDeviceOffline = useIsOffline()
  const isOffline = requirementsCache.isOffline || isDeviceOffline
  const load = requirementsCache.reload

  // Gear gets its own cache rather than riding along with the requirements
  // fetch, because it is the one thing on this screen that is NOT trip-scoped:
  // `Item` is the user's own closet, referenced by a trip only through a
  // requirement contribution or a packing entry. Folding it in gave it no
  // offline state of its own, so a device with cached gear but no cached
  // requirements showed the gear with its actions still enabled — and tapping
  // one failed against the network.
  const gearCache = useLiveCache<Item[]>({
    fetchLive: () => getMyItems(),
    loadCache: async () => (await loadGearCache()).map(cachedGearToItem),
    saveCache: (items) => saveGearCache(items),
    isCacheEmpty: (items) => items.length === 0,
    cacheKey: CACHE_KEY.gear,
  })
  const myItems = gearCache.data ?? []
  const isGearOffline = gearCache.isOffline || isDeviceOffline
  const loadGear = gearCache.reload

  // The kit resolves independently of the requirements above: it is a different
  // endpoint (personal packing, not the trip inventory), so one can be cached
  // while the other is live.
  const kitCache = useLiveCache<PersonalPackingItem[]>({
    fetchLive: () => getPackingItems(id),
    loadCache: async () => {
      const cached = await loadKitCache(id)
      // Rebuilt into the DTO shape the render below already reads, same as the
      // requirement cache does — keeps one render path for both sources.
      return cached.map((entry) => ({
        id: entry.id,
        checked: entry.checked,
        item: { id: entry.itemId ?? undefined, name: entry.itemName },
      })) as PersonalPackingItem[]
    },
    saveCache: (entries) => saveKitCache(id, entries),
    isCacheEmpty: (entries, cachedAt) => entries.length === 0 && cachedAt === null,
    cacheKey: CACHE_KEY.tripKit(id),
  })
  const packingItems = kitCache.data
  const kitError = kitCache.error
  const isKitOffline = kitCache.isOffline || isDeviceOffline
  const loadKit = kitCache.reload
  const setPackingItems = kitCache.setData
  const setKitError = kitCache.setError

  // Group slots this paddler covered offline, not yet sent (M9d WP6).
  const { pending, dismiss } = useQueuedChanges()
  const queuedContributions = pending.filter(
    (change) =>
      change.entityType === MUTATION_ENTITY.CONTRIBUTION &&
      change.operation === MUTATION_OPERATION.CREATE &&
      change.payload.tripId === id,
  )

  // On focus, not only on mount: gear added or typed on the Gear screen has to count on return.
  // The kit loads here too rather than on first tab press, so that its cache is filled for a
  // paddler who only reads it once offline, at the put-in.
  useFocusEffect(
    useCallback(() => {
      void load()
      void loadGear()
      void loadKit()
    }, [load, loadGear, loadKit]),
  )

  // Someone else changed the trip's requirements, a contribution, or the crew who cover
  // them (M36). The paddler's own gear closet is not trip-scoped, so it is left alone.
  useTripChanges(
    id,
    () => {
      void load()
      void loadKit()
    },
    { tables: INVENTORY_CHANGE_TABLES },
  )

  function selectTab(next: Tab) {
    setTab(next)
  }

  async function handleAddRequirement(name: string, gearTypeId: string): Promise<boolean> {
    if (!inventoryId) return false
    try {
      // The type carries its own category, which the server takes from it.
      const created = await addRequirement(inventoryId, { name, gearTypeId })
      requirementsCache.setData((prev) => [...(prev ?? []), created])
      // A filter could hide what was just added, which reads as the add having failed.
      setActiveCategories([])
      return true
    } catch (err) {
      requirementsCache.setError(err instanceof Error ? err.message : "Failed to add requirement.")
      return false
    }
  }

  async function handleSetType(requirement: TripRequirement, gearType: GearType) {
    if (!inventoryId || !requirement.id || !gearType.id) return
    setBusyId(requirement.id)
    try {
      const updated = await setRequirementGearType(inventoryId, requirement.id, gearType.id)
      requirementsCache.setData((prev) => prev?.map((r) => (r.id === requirement.id ? updated : r)) ?? null)
    } catch (err) {
      requirementsCache.setError(err instanceof Error ? err.message : "Failed to set the type.")
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemoveRequirement(requirement: TripRequirement) {
    if (!inventoryId || !requirement.id) return
    setBusyId(requirement.id)
    try {
      await removeRequirement(inventoryId, requirement.id)
      requirementsCache.setData((prev) => prev?.filter((r) => r.id !== requirement.id) ?? null)
    } catch (err) {
      requirementsCache.setError(
        err instanceof Error ? err.message : "Failed to remove requirement.",
      )
    } finally {
      setBusyId(null)
    }
  }

  function confirmRemoveRequirement(requirement: TripRequirement) {
    Alert.alert(
      "Remove this requirement?",
      "Any contributions to it will be lost.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => void handleRemoveRequirement(requirement),
        },
      ],
    )
  }

  // M9d WP6: offline, kit changes and covering a group slot are queued and shown
  // at once. The kit is also written back to its cache, so reopening the screen
  // offline still shows the change before it has been sent.
  function showKitOffline(next: PersonalPackingItem[]) {
    setPackingItems(next)
    void saveKitCache(id, next).catch(() => undefined)
  }

  // Lending the group something the paddler needs themselves asks first (M44): it is on their
  // own kit for this trip, or it is their only one of its type.
  function chooseCover(requirement: TripRequirement, item: Item) {
    const cautions = coverCautions(item, myItems, myKitItemIds)
    if (cautions.length === 0) {
      void handleContribute(requirement, item)
      return
    }
    Alert.alert(
      `Lend your ${item.name} to the group?`,
      cautions.map((caution) => cautionText(caution, item)).join("\n"),
      [
        { text: "Cancel", style: "cancel" },
        { text: "Bring it", onPress: () => void handleContribute(requirement, item) },
      ],
    )
  }

  async function handleContribute(requirement: TripRequirement, item: Item) {
    if (!requirement.id || !item.id) return
    if (isOffline) {
      await queueContribution(id, requirement.id, item.id)
      setCoveringId(null)
      return
    }
    if (!inventoryId) return
    setBusyId(requirement.id)
    try {
      const updated = await contributeItem(inventoryId, requirement.id, item.id)
      requirementsCache.setData(
        (prev) => prev?.map((r) => (r.id === requirement.id ? updated : r)) ?? null,
      )
      setCoveringId(null)
    } catch (err) {
      requirementsCache.setError(err instanceof Error ? err.message : "Failed to contribute item.")
    } finally {
      setBusyId(null)
    }
  }

  async function handleUnclaim(requirement: TripRequirement) {
    if (!inventoryId || !requirement.id) return
    setBusyId(requirement.id)
    try {
      await unclaimRequirement(inventoryId, requirement.id)
      await load()
    } catch (err) {
      requirementsCache.setError(
        err instanceof Error ? err.message : "Failed to withdraw contribution.",
      )
    } finally {
      setBusyId(null)
    }
  }

  async function handleTogglePacking(entry: PersonalPackingItem) {
    if (!entry.id) return
    if (isKitOffline) {
      await queuePackingToggle(entry.id, !entry.checked)
      showKitOffline(
        (packingItems ?? []).map((p) => (p.id === entry.id ? { ...p, checked: !entry.checked } : p)),
      )
      return
    }
    setBusyId(entry.id)
    try {
      const updated = await togglePackingItem(entry.id, !entry.checked)
      setPackingItems((prev) => prev?.map((p) => (p.id === entry.id ? updated : p)) ?? null)
    } catch (err) {
      setKitError(err instanceof Error ? err.message : "Failed to update your kit.")
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemovePacking(entry: PersonalPackingItem) {
    if (!entry.id) return
    if (isKitOffline) {
      await queuePackingRemove(entry.id)
      showKitOffline((packingItems ?? []).filter((p) => p.id !== entry.id))
      return
    }
    setBusyId(entry.id)
    try {
      await removePackingItem(entry.id)
      setPackingItems((prev) => prev?.filter((p) => p.id !== entry.id) ?? null)
    } catch (err) {
      setKitError(err instanceof Error ? err.message : "Failed to remove from your kit.")
    } finally {
      setBusyId(null)
    }
  }

  function confirmRemovePacking(entry: PersonalPackingItem) {
    Alert.alert("Remove from your kit?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => void handleRemovePacking(entry) },
    ])
  }

  async function handleAddPacking(item: Item) {
    if (!item.id) return
    if (isKitOffline || isGearOffline) {
      const entryId = await queuePackingAdd(id, item.id)
      showKitOffline([
        ...(packingItems ?? []),
        { id: entryId, checked: false, item: { id: item.id, name: item.name } } as PersonalPackingItem,
      ])
      return
    }
    setBusyId(item.id)
    try {
      const created = await addPackingItem(id, item.id)
      setPackingItems((prev) => [...(prev ?? []), created])
    } catch (err) {
      setKitError(err instanceof Error ? err.message : "Failed to add to your kit.")
    } finally {
      setBusyId(null)
    }
  }

  const myKitItemIds = new Set(
    (packingItems ?? []).map((p) => p.item?.id).filter((itemId): itemId is string => !!itemId),
  )
  const unpackedOwnedItems = myItems.filter(
    (item) => item.status === "owned" && item.id && !myKitItemIds.has(item.id),
  )

  // What can cover a requirement: the shared rule, less what is already queued to cover another
  // one on this trip and not sent yet, which the server's record does not show.
  function candidatesFor(requirement: TripRequirement): Item[] {
    const queuedElsewhere = new Set(
      queuedContributions
        .filter((change) => change.entityId !== requirement.id)
        .map((change) => change.payload.itemId as string),
    )
    return coverCandidates(requirement, myItems, requirements ?? [], userId ?? undefined).filter(
      (item) => !(item.id && queuedElsewhere.has(item.id)),
    )
  }

  const buckets = bucketByCategory(requirements ?? [], (r) => r.category, categories)
  const visibleBuckets =
    activeCategories.length === 0
      ? buckets
      : buckets.filter((bucket) => activeCategories.includes(bucket.key))

  function toggleCategory(key: string) {
    setActiveCategories((current) =>
      current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key],
    )
  }

  return (
    <Screen edges={["bottom"]}>
      {header}
      <Row className="gap-2 px-4 pt-3">
        <Chip active={tab === "group"} onPress={() => selectTab("group")}>
          Group
        </Chip>
        <Chip active={tab === "kit"} onPress={() => selectTab("kit")}>
          My kit
        </Chip>
      </Row>

      {tab === "group" && requirements === null && !error && (
        <CenteredSpinner testID="requirements-loading" />
      )}
      {tab === "kit" && packingItems === null && !kitError && (
        <CenteredSpinner testID="kit-loading" />
      )}

      {tab === "group" && (
        <CategoryFilter
          className="mt-3"
          options={buckets}
          active={activeCategories}
          onToggle={toggleCategory}
          onClear={() => setActiveCategories([])}
        />
      )}

      {tab === "group" && (
        <ScrollView testID="requirement-list" contentContainerClassName="gap-3 p-4">
          <OfflineNotice
            visible={requirementsCache.isOffline}
            cachedAt={requirementsCache.cachedAt}
            onRetry={() => void requirementsCache.reload()}
          >
            Covering an item is sent when you have signal. Adding, removing and withdrawing need a
            connection.
          </OfflineNotice>
          {/* The form waits too: until the trip arrives there is no inventory to add to. */}
          {(requirements !== null || error) && (
            <AddRequirementForm
              gearTypes={gearTypes}
              disabled={isOffline}
              onAdd={handleAddRequirement}
            />
          )}
          {error && <Text className="text-sm text-destructive">{error}</Text>}
          {requirements?.length === 0 && (
            <EmptyPanel
              icon={PackageIcon}
              title="No requirements yet"
              description="Add what the group needs above. Paddlers then cover it from their own gear."
            />
          )}
          {/* Not "No requirements yet": they are there, the filter is hiding them. */}
          {!!requirements?.length && visibleBuckets.length === 0 && (
            <EmptyPanel
              icon={PackageIcon}
              title="Nothing in those categories"
              description="Clear a filter to see the rest of the requirements."
            />
          )}
          {visibleBuckets.flatMap((bucket) => [
            <SectionLabel
              key={`group-${bucket.key}`}
              testID="requirement-group"
              className="pt-1"
            >
              {bucket.label}
            </SectionLabel>,
            ...bucket.entries.map((requirement) => {
              const myContribution = requirement.contributions?.find(
                (c) => c.member?.user?.id === userId,
              )
              const queuedContribution = queuedContributions.find(
                (change) => change.entityId === requirement.id,
              )
              const candidates = candidatesFor(requirement)
              const offer = queuedContribution
                ? "queued"
                : myContribution
                  ? "mine"
                  : isDocumentRequirement(requirement)
                    ? "document"
                    : !requirement.gearType
                      ? "untyped"
                      : candidates.length === 0
                        ? "none"
                        : candidates.length === 1
                          ? "one"
                          : "several"
              return (
                <Card key={requirement.id}>
                  <CardHeader>
                    <Row className="justify-between">
                      <CardTitle className="flex-1" numberOfLines={1}>
                        {requirement.name}
                      </CardTitle>
                      <Row className="items-center gap-1.5">
                        {requirement.status === "covered" ? (
                          <PackageCheckIcon size={12} color={palette.ocean500} />
                        ) : (
                          <PackageIcon size={12} color={palette.ocean500} />
                        )}
                        <Badge variant={requirement.status === "covered" ? "default" : "secondary"}>
                          {requirement.status === "covered" ? "Covered" : "Needed"}
                        </Badge>
                      </Row>
                    </Row>
                  </CardHeader>
                  <CardContent className="gap-2">
                    {!!requirement.contributions?.length && (
                      <Stack className="gap-1">
                        {requirement.contributions.map((c) => (
                          <Text key={c.id} className="text-sm text-muted-foreground">
                            {c.member?.user?.username ?? "Someone"} · {c.item?.name ?? "an item"}
                          </Text>
                        ))}
                      </Stack>
                    )}
                    {queuedContribution && (
                      <Text className="text-xs text-muted-foreground">
                        {`You're bringing ${
                          myItems.find((item) => item.id === queuedContribution.payload.itemId)?.name ??
                          "an item"
                        } (not sent yet)`}
                      </Text>
                    )}
                    {offer === "document" && (
                      <Text className="text-sm text-muted-foreground">
                        Paperwork is kept under Logistics.
                      </Text>
                    )}
                    {offer === "untyped" && (
                      <SetRequirementType
                        requirementName={requirement.name ?? ""}
                        gearTypes={gearTypes}
                        disabled={isOffline || busyId === requirement.id}
                        onSet={(gearType) => void handleSetType(requirement, gearType)}
                      />
                    )}
                    {offer === "none" && (
                      <Text className="text-sm text-muted-foreground">
                        {`You have no ${gearTypeNoun(requirement.gearType?.name ?? "item")} to bring.`}
                      </Text>
                    )}
                    <Row className="flex-wrap gap-2" testID={`requirement-actions-${requirement.id}`}>
                      {requirement.proposedBy?.user?.id === userId && (
                        <Button
                          size="sm"
                          variant="destructive-outline"
                          disabled={busyId === requirement.id || isOffline}
                          onPress={() => confirmRemoveRequirement(requirement)}
                        >
                          Remove
                        </Button>
                      )}
                      {queuedContribution && (
                        <Button
                          size="sm"
                          variant="outline"
                          onPress={() => void dismiss(queuedContribution.mutationId)}
                        >
                          Undo
                        </Button>
                      )}
                      {offer === "mine" && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === requirement.id || isOffline}
                          onPress={() => void handleUnclaim(requirement)}
                        >
                          Withdraw
                        </Button>
                      )}
                      {/* One item can fill it: one tap. */}
                      {offer === "one" && (
                        <Button
                          size="sm"
                          disabled={busyId === requirement.id}
                          onPress={() => chooseCover(requirement, candidates[0])}
                        >
                          {`Bring my ${candidates[0].name}`}
                        </Button>
                      )}
                      {offer === "several" && (
                        <Button
                          size="sm"
                          disabled={busyId === requirement.id}
                          onPress={() =>
                            setCoveringId(coveringId === requirement.id ? null : (requirement.id ?? null))
                          }
                        >
                          Cover
                        </Button>
                      )}
                      {offer === "none" && (
                        <Link href="/gear" asChild>
                          <Button size="sm" variant="outline">
                            Add one in Gear
                          </Button>
                        </Link>
                      )}
                    </Row>
                    {coveringId === requirement.id && candidates.length > 1 && (
                      <Stack className="gap-1 pt-1">
                        {candidates.map((item) => (
                          <Button
                            key={item.id}
                            size="sm"
                            variant="outline"
                            onPress={() => chooseCover(requirement, item)}
                          >
                            {item.name}
                          </Button>
                        ))}
                      </Stack>
                    )}
                  </CardContent>
                </Card>
              )
            }),
          ])}
        </ScrollView>
      )}

      {tab === "kit" && (
        <ScrollView contentContainerClassName="gap-3 p-4">
          <OfflineNotice
            visible={kitCache.isOffline}
            cachedAt={kitCache.cachedAt}
            onRetry={() => void kitCache.reload()}
          >
            Packing, adding and removing are saved here and sent when you have signal.
          </OfflineNotice>
          {kitError && <Text className="text-sm text-destructive">{kitError}</Text>}
          {packingItems?.length === 0 && (
            <EmptyPanel
              icon={PackageCheckIcon}
              title="Nothing in your kit yet"
              description="What you pack for this trip is listed here."
            />
          )}
          {/* Same shape as a Group requirement card: the name as the title, the
              state as an icon and a labelled badge, the actions in a row below.
              The packed state used to live only in the name button's variant,
              which nobody could read as "packed" without already knowing. */}
          {(packingItems ?? []).map((entry) => (
            <Card key={entry.id}>
              <CardHeader>
                <Row className="justify-between">
                  <CardTitle className="flex-1" numberOfLines={1}>
                    {entry.item?.name ?? "Item"}
                  </CardTitle>
                  <Row className="items-center gap-1.5">
                    {entry.checked ? (
                      <PackageCheckIcon size={12} color={palette.ocean500} />
                    ) : (
                      <PackageIcon size={12} color={palette.ocean500} />
                    )}
                    <Badge variant={entry.checked ? "default" : "secondary"}>
                      {entry.checked ? "Packed" : "To pack"}
                    </Badge>
                  </Row>
                </Row>
              </CardHeader>
              <CardContent>
                <Row className="gap-2">
                  <Button
                    size="sm"
                    variant="destructive-outline"
                    disabled={busyId === entry.id}
                    onPress={() => confirmRemovePacking(entry)}
                  >
                    Remove
                  </Button>
                  <Button
                    size="sm"
                    variant={entry.checked ? "outline" : "default"}
                    disabled={busyId === entry.id}
                    onPress={() => void handleTogglePacking(entry)}
                  >
                    {entry.checked ? "Unpack" : "Pack"}
                  </Button>
                </Row>
              </CardContent>
            </Card>
          ))}
          {unpackedOwnedItems.length > 0 && (
            <Stack className="gap-2 pt-2">
              {/* Kept working offline on purpose: "what do I own that isn't in
                  this trip's kit" is exactly the question asked at a put-in. */}
              <Text className="text-sm font-semibold text-foreground">Add from your gear</Text>
              {unpackedOwnedItems.map((item) => (
                <Button
                  key={item.id}
                  size="sm"
                  variant="outline"
                  disabled={busyId === item.id}
                  onPress={() => void handleAddPacking(item)}
                >
                  Add {item.name}
                </Button>
              ))}
            </Stack>
          )}
        </ScrollView>
      )}
    </Screen>
  )
}
