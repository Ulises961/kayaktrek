import { Stack as RouterStack, useFocusEffect } from "expo-router"
import { DrawerToggleButton } from "expo-router/drawer"
import { CheckIcon, PocketKnifeIcon, Trash2Icon } from "lucide-react-native"
import { useCallback, useEffect, useMemo, useState } from "react"
import { ActivityIndicator, Alert, RefreshControl, ScrollView } from "react-native"

import type { GearType } from "@shared/dtos/gear-type"
import { ITEM_STATUS, type Item } from "@shared/dtos/item"
import { nameSaysGearType } from "@shared/inventory/format"
import { lightTokens } from "@shared/tokens"

import { GearTypePicker } from "@mobile/components/inventory/gear-type-picker"
import { Button } from "@mobile/components/ui/button"
import { Chip } from "@mobile/components/ui/chip"
import { EmptyPanel } from "@mobile/components/ui/empty-panel"
import { CreateAction } from "@mobile/components/ui/create-action"
import { Row, Screen, Stack } from "@mobile/components/ui/layout"
import { ListGroup, ListGroupRow } from "@mobile/components/ui/list-group"
import { SectionLabel } from "@mobile/components/ui/section-label"
import { OfflineNotice } from "@mobile/components/ui/offline-notice"
import { Text } from "@mobile/components/ui/text"
import { CACHE_KEY } from "@mobile/lib/db/cache-freshness"
import { type GearCardData, loadGearCache, saveGearCache } from "@mobile/lib/db/gear-cache"
import { useLiveCache } from "@mobile/lib/db/use-live-cache"
import {
  deleteItem,
  getGearTypes,
  getMyItems,
  markItemOwned,
  setDefaultPack,
  setItemGearType,
} from "@mobile/lib/inventory/actions"
import { recheckConnectivity, useIsOffline } from "@mobile/lib/network/use-is-offline"

const UNCATEGORISED = "Uncategorised"
const UNCATEGORISED_SLUG = "uncategorised"

// The cache stores a category's name, not the full ItemCategory — so the slug
// the filter chips key on is derived here. Only internal consistency matters:
// the chips and the filter both read it off this same array, never off a
// server-issued slug, so a derived value cannot disagree with anything.
function toItem(gear: GearCardData): Item {
  return {
    id: gear.id,
    name: gear.name,
    status: gear.status as Item["status"],
    defaultPack: gear.defaultPack,
    category: gear.categoryName
      ? { name: gear.categoryName, slug: gear.categoryName.toLowerCase() }
      : null,
    gearType: gear.gearType,
  } as Item
}

// The type is read beside the name, unless the name already says it: "Spare paddle" is a Paddle.
function typeControlText(item: Item): string {
  if (!item.gearType) return "Set type"
  return nameSaysGearType(item.name, item.gearType.name) ? "Change type" : item.gearType.name
}

// A cached item keeps its type's slug, not its id, so the picker finds the chosen type by slug.
function chosenTypeId(item: Item, gearTypes: GearType[]): string | null {
  if (!item.gearType) return null
  return (
    item.gearType.id ??
    gearTypes.find((gearType) => gearType.slug === item.gearType?.slug)?.id ??
    null
  )
}

// Mobile's cut of web's gear closet (frontend/components/inventory/gear-closet.tsx):
// the paddler's own kit, grouped by category, with M10's default-pack flag on each
// item. Items are personal and never tied to an inventory — a trip requirement points
// at one, it does not own it.
export default function GearScreen() {
  const [gearTypes, setGearTypes] = useState<GearType[]>([])
  const [refreshing, setRefreshing] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)

  // M9c WP7 tier 3: this screen shipped with no offline handling, so a failed
  // fetch showed an error even though `cached_gear` already existed and the
  // Items screen was already reading it. "Did I pack the spare paddle" is asked
  // at the put-in, which is exactly where there is no signal.
  const gearCache = useLiveCache<Item[]>({
    fetchLive: getMyItems,
    loadCache: async () => (await loadGearCache()).map(toItem),
    saveCache: saveGearCache,
    isCacheEmpty: (gear) => gear.length === 0,
    cacheKey: CACHE_KEY.gear,
  })
  const items = gearCache.data
  const error = gearCache.error
  // Two different facts. `isShowingCache` is about the data on screen; the
  // device's connectivity is about whether acting on it can work. Only the
  // first used to disable the controls, so a closet loaded with signal kept
  // offering "Add gear" after airplane mode went on — found on a device.
  const isShowingCache = gearCache.isOffline
  const isDeviceOffline = useIsOffline()
  const isOffline = isShowingCache || isDeviceOffline
  const setError = gearCache.setError

  // headerLeft: see (drawer)/(trips)/index.tsx's comment — this is the "Gear" drawer
  // item's root screen, so it supplies its own menu button.
  const header = (
    <RouterStack.Screen options={{ title: "Gear", headerLeft: () => <DrawerToggleButton /> }} />
  )

  // Multi-select, mirroring Explore's season chips: "paddling and camping" is a real
  // question to ask of a kit list, and a single-select row cannot answer it.
  const [activeSlugs, setActiveSlugs] = useState<string[]>([])

  const reload = gearCache.reload
  const load = useCallback(async () => {
    try {
      await reload()
    } finally {
      setRefreshing(false)
    }
  }, [reload])

  // On focus rather than on mount: coming back from Add gear has to show the new item.
  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  useEffect(() => {
    // Types are only offered for changing gear, which needs a connection anyway.
    void getGearTypes()
      .then(setGearTypes)
      .catch(() => {})
  }, [])

  // Built from the gear on hand rather than the full category list: a chip that
  // filters down to an empty closet is a dead control. Uncategorised earns a chip only
  // when something is actually unfiled.
  const filters = useMemo(() => {
    const seen = new Map<string, string>()
    for (const item of items ?? []) {
      if (item.category?.slug) seen.set(item.category.slug, item.category.name)
      else seen.set(UNCATEGORISED_SLUG, UNCATEGORISED)
    }
    return [...seen.entries()]
      .map(([slug, name]) => ({ slug, name }))
      .sort((a, b) =>
        a.slug === UNCATEGORISED_SLUG
          ? 1
          : b.slug === UNCATEGORISED_SLUG
            ? -1
            : a.name.localeCompare(b.name),
      )
  }, [items])

  const visible = useMemo(() => {
    if (activeSlugs.length === 0) return items ?? []
    return (items ?? []).filter((item) =>
      activeSlugs.includes(item.category?.slug ?? UNCATEGORISED_SLUG),
    )
  }, [items, activeSlugs])

  // Grouped by category name, with uncategorised gear kept rather than dropped —
  // `category` is nullish on the DTO, and an item vanishing from the closet because
  // nobody filed it is worse than a catch-all heading.
  const grouped = useMemo(() => {
    const groups = new Map<string, Item[]>()
    for (const item of visible) {
      const key = item.category?.name ?? UNCATEGORISED
      groups.set(key, [...(groups.get(key) ?? []), item])
    }
    return [...groups.entries()].sort(([a], [b]) =>
      a === UNCATEGORISED ? 1 : b === UNCATEGORISED ? -1 : a.localeCompare(b),
    )
  }, [visible])

  function toggleFilter(slug: string) {
    setActiveSlugs((current) =>
      current.includes(slug) ? current.filter((entry) => entry !== slug) : [...current, slug],
    )
  }

  async function toggleDefault(item: Item) {
    // Every mutation on this screen is guarded the same way: the cached closet
    // is a faithful read of the last sync, but acting on it would fail against
    // the network, and a control that looks live and then fails is worse than
    // one that is plainly unavailable.
    if (!item.id || isOffline) return
    setBusyId(item.id)
    try {
      await setDefaultPack(item.id, !item.defaultPack)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update gear.")
    } finally {
      setBusyId(null)
    }
  }

  async function markOwned(item: Item) {
    if (!item.id || isOffline) return
    setBusyId(item.id)
    setError(null)
    try {
      await markItemOwned(item.id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update gear.")
    } finally {
      setBusyId(null)
    }
  }

  async function changeGearType(item: Item, gearType: GearType | null) {
    if (!item.id || isOffline) return
    setBusyId(item.id)
    setError(null)
    try {
      await setItemGearType(item.id, gearType?.id ?? null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update gear.")
    } finally {
      setBusyId(null)
    }
  }

  function confirmDelete(item: Item) {
    if (isOffline) return
    Alert.alert("Delete this gear?", `${item.name} will be removed from your closet.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void deleteItem(item.id as string)
            .then(load)
            .catch((err) =>
              setError(err instanceof Error ? err.message : "Failed to delete gear."),
            )
        },
      },
    ])
  }

  if (items === null && !error) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center">
        {header}
        <ActivityIndicator />
      </Screen>
    )
  }

  return (
    <Screen edges={["bottom"]}>
      {header}
      {/* Its own screen (M45), and it needs the server. */}
      <CreateAction
        label="Add gear"
        href="/gear/new"
        disabled={isOffline}
        testID="gear-add-open"
      />

      <ScrollView
        contentContainerClassName="gap-4 p-4"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true)
              // A pull-to-refresh means "check again, properly" — NetInfo's
              // own passive state can lag a real reconnect, so force it to
              // re-evaluate before trusting the fetch that follows.
              void recheckConnectivity().then(load)
            }}
          />
        }
      >
        <OfflineNotice
          visible={isShowingCache}
          cachedAt={gearCache.cachedAt}
          onRetry={() => void load()}
        >
          Adding, deleting and changing default pack need a connection.
        </OfflineNotice>
        {error && <Text className="text-sm text-destructive">{error}</Text>}
        {error && items === null && (
          <Button
            onPress={() => void load()}
            testID="gear-retry"
            className="self-start"
          >
            Try again
          </Button>
        )}

        {/* Same idiom as Explore's sort row: a horizontal chip rail that is visible at
            rest rather than hidden behind a filter sheet. A kit list is short enough
            that the filter belongs on screen beside what it filters. */}
        {filters.length > 1 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 pr-4"
            className="max-h-11 grow-0"
          >
            <Chip
              active={activeSlugs.length === 0}
              onPress={() => setActiveSlugs([])}
              testID="filter-all"
            >
              All
            </Chip>
            {filters.map((filter) => (
              <Chip
                key={filter.slug}
                active={activeSlugs.includes(filter.slug)}
                onPress={() => toggleFilter(filter.slug)}
                testID={`filter-${filter.slug}`}
              >
                {filter.name}
              </Chip>
            ))}
          </ScrollView>
        )}

        {items !== null && items.length === 0 ? (
          <EmptyPanel
            icon={PocketKnifeIcon}
            title="No gear yet"
            description="Add the kit you own and it can be suggested onto future trips automatically."
          />
        ) : visible.length === 0 ? (
          // Not "No gear yet" — the kit is there, the filter is hiding it, and telling
          // someone their closet is empty when it is not is the worse error.
          <EmptyPanel
            icon={PocketKnifeIcon}
            title="Nothing in those categories"
            description="Clear a filter to see the rest of your closet."
          />
        ) : (
          grouped.map(([category, categoryItems]) => (
            <Stack key={category} className="gap-2">
              {/* testID because a category name now appears twice on screen — once as a
                  filter chip, once as this heading — so a by-text query is ambiguous. */}
              <SectionLabel testID={`section-${category}`}>{category}</SectionLabel>
              {/* One card per category, a hairline between items (M45): web's ListRow. */}
              <ListGroup>
                {categoryItems.map((item) => (
                  <ListGroupRow key={item.id}>
                    <Row className="justify-between gap-2">
                      <Stack className="flex-1 gap-0.5">
                        <Text className="text-sm font-medium" numberOfLines={1}>
                          {item.name}
                        </Text>
                        {/* What it is (M44), which decides the requirement it can cover. */}
                        <GearTypePicker
                          inline
                          inlineText={typeControlText(item)}
                          gearTypes={gearTypes}
                          value={chosenTypeId(item, gearTypes)}
                          onChange={(gearType) => void changeGearType(item, gearType)}
                          disabled={isOffline || busyId === item.id}
                          label={
                            item.gearType
                              ? `Change the type of ${item.name}`
                              : `Set the type of ${item.name}`
                          }
                        />
                      </Stack>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        accessibilityLabel={`Delete ${item.name}`}
                        disabled={isOffline}
                        onPress={() => confirmDelete(item)}
                        testID={`delete-${item.id}`}
                        icon={<Trash2Icon size={14} color={lightTokens.mutedForeground} />}
                      />
                    </Row>

                    {/* M10's cross-trip personalisation, and the only thing on this
                        screen that changes what a future trip looks like — so it is a
                        labelled control rather than a bare icon. */}
                    <Row className="flex-wrap gap-2">
                      <Chip
                        active={!!item.defaultPack}
                        disabled={isOffline || busyId === item.id}
                        onPress={() => void toggleDefault(item)}
                        testID={`default-pack-${item.id}`}
                      >
                        <Row className="items-center gap-1.5">
                          {item.defaultPack && (
                            <CheckIcon size={12} color={lightTokens.primaryForeground} />
                          )}
                          <Text
                            className={
                              item.defaultPack
                                ? "text-sm text-primary-foreground"
                                : "text-sm text-foreground"
                            }
                          >
                            Pack by default
                          </Text>
                        </Row>
                      </Chip>
                      {item.status !== ITEM_STATUS.OWNED && (
                        <Chip
                          disabled={isOffline || busyId === item.id}
                          onPress={() => void markOwned(item)}
                          testID={`own-${item.id}`}
                        >
                          I have this
                        </Chip>
                      )}
                    </Row>
                  </ListGroupRow>
                ))}
              </ListGroup>
            </Stack>
          ))
        )}
      </ScrollView>
    </Screen>
  )
}
