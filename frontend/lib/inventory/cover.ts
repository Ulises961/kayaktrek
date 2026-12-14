// Covering a group requirement with one's own gear (M44). Pure, so mobile reuses it through
// `@shared/inventory/cover`. The server enforces the same rules; these only decide what to offer
// and when to ask first.

import { GEAR_NATURE } from "@/lib/dtos/gear-type"
import type { TripRequirement } from "@/lib/dtos/inventory"
import type { Item } from "@/lib/dtos/item"

export const COVER_CAUTIONS = ["on-my-kit", "only-one"] as const
export type CoverCaution = (typeof COVER_CAUTIONS)[number]
export const COVER_CAUTION = {
  ON_MY_KIT: "on-my-kit",
  ONLY_ONE: "only-one",
} as const satisfies Record<string, CoverCaution>

/**
 * My items that can cover the requirement: owned, never personal gear, of the requirement's type
 * when it has one, and not already covering another requirement on this trip.
 */
export function coverCandidates(
  requirement: TripRequirement,
  myItems: Item[],
  requirements: TripRequirement[],
  currentUserId: string | undefined,
): Item[] {
  const coveringElsewhere = new Set(
    requirements
      .filter((other) => other.id !== requirement.id)
      .flatMap((other) => other.contributions ?? [])
      .filter((contribution) => contribution.member?.user?.id === currentUserId)
      .map((contribution) => contribution.item?.id)
      .filter((id): id is string => !!id),
  )
  return myItems.filter(
    (item) =>
      item.status === "owned" &&
      item.gearType?.nature !== GEAR_NATURE.PERSONAL &&
      (!requirement.gearType || item.gearType?.slug === requirement.gearType.slug) &&
      !(item.id && coveringElsewhere.has(item.id)),
  )
}

/**
 * Why to ask before lending this item to the group: it is on my own kit for this trip, or it is
 * the only item of its type I own. Empty when it can go straight through.
 */
export function coverCautions(
  item: Item,
  myItems: Item[],
  myKitItemIds: Set<string>,
): CoverCaution[] {
  const cautions: CoverCaution[] = []
  if (item.id && myKitItemIds.has(item.id)) cautions.push(COVER_CAUTION.ON_MY_KIT)
  const typeSlug = item.gearType?.slug
  if (typeSlug) {
    const ownedOfType = myItems.filter(
      (mine) => mine.status === "owned" && mine.gearType?.slug === typeSlug,
    )
    if (ownedOfType.length === 1) cautions.push(COVER_CAUTION.ONLY_ONE)
  }
  return cautions
}

/**
 * A requirement for paperwork ("Permits / licences"): untyped on purpose, since no gear covers it.
 */
export function isDocumentRequirement(requirement: TripRequirement): boolean {
  return !requirement.gearType && requirement.category === "travel"
}
