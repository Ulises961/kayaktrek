import { notFound } from "next/navigation"
import { PackageIcon } from "lucide-react"
import { apiGet } from "@/lib/api/client"
import { ItemsSchema } from "@/lib/dtos/item"
import { ItemCategoriesSchema } from "@/lib/dtos/item-category"
import { GearTypesSchema } from "@/lib/dtos/gear-type"
import { PersonalPackingItemsSchema } from "@/lib/dtos/personal-packing"
import { getTripCore } from "@/lib/trips/core"
import { getSession } from "@/lib/auth/session"
import { deriveMembership } from "@/lib/trips/membership"
import { RequirementsChecklist } from "@/components/inventory/requirements-checklist"

// Group requirements sub-segment — the collaborative checklist. The private
// My kit moved to its own /items/kit segment (M12 §P).
export default async function TripItemsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params

  const trip = await getTripCore(id)
  if (!trip) notFound()

  const session = await getSession()
  const { isMember } = deriveMembership(trip, session)

  // Cover needs the member's own gear, and their kit for this trip to know when to ask first; the
  // headings need the category names behind the slugs the requirements store; a new requirement
  // picks a gear type.
  const [myItems, myKit, categories, gearTypes] = await Promise.all([
    isMember
      ? apiGet("/api/item/all")
          .then((raw) => ItemsSchema.parse(raw))
          .catch(() => [])
      : [],
    isMember
      ? apiGet(`/api/packing/trip/${id}`)
          .then((raw) => PersonalPackingItemsSchema.parse(raw))
          .catch(() => [])
      : [],
    apiGet("/api/item-categories")
      .then((raw) => ItemCategoriesSchema.parse(raw))
      .catch(() => []),
    apiGet("/api/gear-types")
      .then((raw) => GearTypesSchema.parse(raw))
      .catch(() => []),
  ])
  const myKitItemIds = myKit
    .map((entry) => entry.item?.id)
    .filter((itemId): itemId is string => !!itemId)

  return (
    <section className="flex flex-col gap-3">
      <p className="flex items-center gap-2 text-sm font-medium">
        <PackageIcon className="text-muted-foreground size-4" />
        Trip inventory
      </p>

      {trip.inventory ? (
        <RequirementsChecklist
          inventoryId={trip.inventory.id!}
          tripId={id}
          requirements={trip.inventory.requirements ?? []}
          categories={categories}
          gearTypes={gearTypes}
          myItems={myItems}
          myKitItemIds={myKitItemIds}
          canManage={isMember}
          currentUserId={session?.userId}
        />
      ) : (
        <p className="text-muted-foreground text-sm italic">
          This trip&rsquo;s inventory isn&rsquo;t available yet.
        </p>
      )}
    </section>
  )
}
