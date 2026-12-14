import { Stack as RouterStack, useRouter } from "expo-router"
import { useEffect, useState } from "react"

import type { GearType } from "@shared/dtos/gear-type"
import { ITEM_STATUS } from "@shared/dtos/item"
import type { ItemCategory } from "@shared/dtos/item-category"

import { GearTypePicker } from "@mobile/components/inventory/gear-type-picker"
import { Chip } from "@mobile/components/ui/chip"
import { FormScreen } from "@mobile/components/ui/form-screen"
import { Input } from "@mobile/components/ui/input"
import { Label } from "@mobile/components/ui/label"
import { Row, Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { createItem, getGearTypes, getItemCategories } from "@mobile/lib/inventory/actions"
import { useIsOffline } from "@mobile/lib/network/use-is-offline"

const header = <RouterStack.Screen options={{ title: "Add gear" }} />

// Adding a piece of gear to the closet (M45: a form is its own screen). The closet reloads
// when it comes back into focus, so the new item is there on return.
export default function NewGearScreen() {
  const router = useRouter()
  const isOffline = useIsOffline()
  const [categories, setCategories] = useState<ItemCategory[]>([])
  const [gearTypes, setGearTypes] = useState<GearType[]>([])
  const [name, setName] = useState("")
  const [categoryId, setCategoryId] = useState<string | null>(null)
  const [gearType, setGearType] = useState<GearType | null>(null)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Both only shape the choices; the form still works with a bare name if either fails.
    void getItemCategories()
      .then(setCategories)
      .catch(() => {})
    void getGearTypes()
      .then(setGearTypes)
      .catch(() => {})
  }, [])

  async function submit() {
    if (!name.trim() || isOffline) return
    setAdding(true)
    setError(null)
    try {
      // A type carries its own category, which the server files the item under.
      await createItem({
        name: name.trim(),
        categoryId: gearType ? null : categoryId,
        gearTypeId: gearType?.id ?? null,
        // The paddler's own closet: unless it is owned it can neither cover nor be packed.
        status: ITEM_STATUS.OWNED,
      })
      router.back()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add gear.")
    } finally {
      setAdding(false)
    }
  }

  return (
    <FormScreen
      submitLabel="Add to closet"
      submittingLabel="Adding…"
      submitting={adding}
      submitDisabled={!name.trim() || isOffline}
      onSubmit={() => void submit()}
      error={error}
      submitTestID="gear-add-submit"
      before={
        <>
          {header}
          {isOffline && (
            <Text className="text-sm text-muted-foreground">Adding gear needs a connection.</Text>
          )}
        </>
      }
    >
      <Stack className="gap-1.5">
        <Label>Name</Label>
        <Input value={name} onChangeText={setName} placeholder="What is it?" testID="gear-name" />
      </Stack>
      <Stack className="gap-1.5">
        <Label>Type</Label>
        <GearTypePicker
          gearTypes={gearTypes}
          value={gearType?.id ?? null}
          onChange={setGearType}
          label="Gear type"
        />
      </Stack>
      {categories.length > 0 && !gearType && (
        <Stack className="gap-1.5">
          <Label>Category</Label>
          <Row className="flex-wrap gap-2">
            {categories.map((category) => (
              <Chip
                key={category.id}
                active={categoryId === category.id}
                onPress={() => setCategoryId(category.id ?? null)}
                testID={`gear-category-${category.slug}`}
              >
                {category.name}
              </Chip>
            ))}
          </Row>
        </Stack>
      )}
    </FormScreen>
  )
}
