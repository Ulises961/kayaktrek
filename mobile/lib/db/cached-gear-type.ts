import { GearNatureSchema, type GearNature, type GearType } from "@shared/dtos/gear-type"

// What a cached item or requirement is (M44), kept as three columns on each cache row: the slug
// Cover matches on, the name it shows, and the nature that keeps personal gear off the group list.
export type CachedGearType = { slug: string; name: string; nature: GearNature }

export function gearTypeColumns(gearType: GearType | null | undefined) {
  return {
    gear_type_slug: gearType?.slug ?? null,
    gear_type_name: gearType?.name ?? null,
    gear_type_nature: gearType?.nature ?? null,
  }
}

/** Null unless all three columns hold something a gear type can be. */
export function gearTypeFromColumns(
  slug: string | null | undefined,
  name: string | null | undefined,
  nature: string | null | undefined,
): CachedGearType | null {
  const parsedNature = GearNatureSchema.safeParse(nature)
  if (!slug || !name || !parsedNature.success) return null
  return { slug, name, nature: parsedNature.data }
}
