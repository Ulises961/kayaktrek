"use server"

import { apiPost, isRedirectError } from "@/lib/api/client"
import { GearTypeSchema, type GearNature, type GearType } from "@/lib/dtos/gear-type"

export type CreateGearTypeResult =
  { success: true; gearType: GearType } | { success: false; error: string }

export interface CreateGearTypeInput {
  name: string
  nature: GearNature
}

// Creates a gear type, or returns the one the name already names: the server matches by slug or
// by the same name in another case, and an existing type keeps its own nature.
export async function createGearType(input: CreateGearTypeInput): Promise<CreateGearTypeResult> {
  try {
    const raw = await apiPost("/api/gear-types/create", { name: input.name, nature: input.nature })
    return { success: true, gearType: GearTypeSchema.parse(raw) }
  } catch (e) {
    if (isRedirectError(e)) throw e
    return {
      success: false,
      error: e instanceof Error ? e.message : "Failed to create the gear type.",
    }
  }
}
