import { z } from "zod"
import { ItemCategorySchema } from "./item-category"

// What a piece of gear is (M44). A group requirement is covered only by an item of its type, and
// the nature says whether gear of that kind can serve the group at all: personal gear stays on
// each paddler's own kit. Public list at GET /api/gear-types; anyone signed in may create one.
export const GEAR_NATURES = ["personal", "shareable"] as const
export const GearNatureSchema = z.enum(GEAR_NATURES)
export type GearNature = z.infer<typeof GearNatureSchema>
export const GEAR_NATURE = {
  PERSONAL: "personal",
  SHAREABLE: "shareable",
} as const satisfies Record<string, GearNature>

export const GearTypeSchema = z.object({
  id: z.uuidv7().optional(),
  slug: z.string(),
  name: z.string(),
  nature: GearNatureSchema,
  category: ItemCategorySchema.nullish(),
})

export type GearType = z.infer<typeof GearTypeSchema>
export const GearTypesSchema = z.array(GearTypeSchema)
