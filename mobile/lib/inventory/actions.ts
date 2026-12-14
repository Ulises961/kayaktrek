import {
  GearTypeSchema,
  GearTypesSchema,
  type GearNature,
  type GearType,
} from "@shared/dtos/gear-type"
import { ITEM_STATUS, ItemSchema, type Item } from "@shared/dtos/item"
import { ItemCategoriesSchema, type ItemCategory } from "@shared/dtos/item-category"
import { TripRequirementSchema, type TripRequirement } from "@shared/dtos/inventory"

import { apiDelete, apiGet, apiPatch, apiPost } from "../api/client"

// A user's gear closet — items are personal, never tied to an inventory
// (backend/Resources/item_resource.py). Used to populate the "cover this
// requirement with one of your owned items" picker.
export async function getMyItems(): Promise<Item[]> {
  const raw = await apiGet<unknown>("/api/item/all")
  if (!Array.isArray(raw)) return []
  return raw.map((row) => ItemSchema.parse(row))
}

// A requirement's type must be shareable (M44): the server refuses a personal one, and takes the
// type's category in place of `category`.
export async function addRequirement(
  inventoryId: string,
  fields: { name: string; category?: string; gearTypeId?: string },
): Promise<TripRequirement> {
  const raw = await apiPost<unknown>(`/api/inventory/${inventoryId}/requirements`, {
    name: fields.name,
    category: fields.category,
    gearTypeId: fields.gearTypeId,
  })
  return TripRequirementSchema.parse(raw)
}

// Says what an untyped requirement needs (M44); the server sets its category from the type.
export async function setRequirementGearType(
  inventoryId: string,
  requirementId: string,
  gearTypeId: string,
): Promise<TripRequirement> {
  const raw = await apiPatch<unknown>(`/api/inventory/${inventoryId}/requirements/${requirementId}`, { gearTypeId })
  return TripRequirementSchema.parse(raw)
}

// What a piece of gear can be (M44). Public reference data, like the item categories.
export async function getGearTypes(): Promise<GearType[]> {
  const raw = await apiGet<unknown>("/api/gear-types")
  return GearTypesSchema.parse(raw)
}

// Creates a gear type, or returns the one the name already names, with that type's own nature.
export async function createGearType(input: { name: string; nature: GearNature }): Promise<GearType> {
  const raw = await apiPost<unknown>("/api/gear-types/create", {
    name: input.name,
    nature: input.nature,
  })
  return GearTypeSchema.parse(raw)
}

// Says what an item is; null leaves it untyped. A type also files the item under its category.
export async function setItemGearType(itemId: string, gearTypeId: string | null): Promise<void> {
  await apiPatch(`/api/item/${itemId}`, { gearTypeId })
}

// Delete-rule collapses to "you may remove only what you proposed" (M6b) —
// enforced server-side; the screen just surfaces the 403 if it doesn't hold.
export async function removeRequirement(inventoryId: string, requirementId: string): Promise<void> {
  await apiDelete(`/api/inventory/${inventoryId}/requirements/${requirementId}`)
}

// Covers a requirement with one of the caller's owned items. Several members
// may each cover the same requirement; each contributes at most once.
export async function contributeItem(
  inventoryId: string,
  requirementId: string,
  itemId: string,
): Promise<TripRequirement> {
  const raw = await apiPost<unknown>(
    `/api/inventory/${inventoryId}/requirements/${requirementId}/contribute`,
    { itemId },
  )
  return TripRequirementSchema.parse(raw)
}

// Removes the caller's own contribution only — never another member's.
export async function unclaimRequirement(
  inventoryId: string,
  requirementId: string,
): Promise<void> {
  await apiDelete(`/api/inventory/${inventoryId}/requirements/${requirementId}/contribute`)
}

// The gear closet's own reads and writes (web's /gear, components/inventory/gear-closet.tsx).
// Items are personal and never tied to an inventory — a trip requirement points at one,
// it does not own it.
export async function getItemCategories(): Promise<ItemCategory[]> {
  const raw = await apiGet<unknown>("/api/item-categories")
  return ItemCategoriesSchema.parse(raw)
}

export async function createItem(input: {
  name: string
  categoryId?: string | null
  gearTypeId?: string | null
  status?: string | null
}): Promise<void> {
  await apiPost("/api/item/create", {
    name: input.name,
    categoryId: input.categoryId ?? null,
    gearTypeId: input.gearTypeId ?? null,
    status: input.status ?? null,
  })
}

// Only owned gear can cover a requirement or go on a kit.
export async function markItemOwned(itemId: string): Promise<void> {
  await apiPatch(`/api/item/${itemId}`, { status: ITEM_STATUS.OWNED })
}

// M10's cross-trip personalisation: an item flagged `defaultPack` is auto-suggested
// onto future trips' private packing lists.
export async function setDefaultPack(itemId: string, defaultPack: boolean): Promise<void> {
  await apiPatch(`/api/item/${itemId}`, { defaultPack })
}

export async function deleteItem(itemId: string): Promise<void> {
  await apiDelete(`/api/item/${itemId}`)
}
