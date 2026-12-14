import { useState } from "react"
import { Modal, Pressable, ScrollView, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { GEAR_NATURE, type GearNature, type GearType } from "@shared/dtos/gear-type"

import { Button } from "@mobile/components/ui/button"
import { Chip } from "@mobile/components/ui/chip"
import { Input } from "@mobile/components/ui/input"
import { Row, Stack } from "@mobile/components/ui/layout"
import { SectionLabel } from "@mobile/components/ui/section-label"
import { Text } from "@mobile/components/ui/text"
import { createGearType } from "@mobile/lib/inventory/actions"

const OTHER_CATEGORY = "Other"

interface GearTypePickerProps {
  gearTypes: GearType[]
  /** The chosen type's id, or null for none. */
  value: string | null
  onChange: (gearType: GearType | null) => void
  /** A group requirement's type: personal types are left out and a new type is shareable. */
  shareableOnly?: boolean
  disabled?: boolean
  /** Quiet text beside an item's name (the type's name, or "Set type") rather than a button. */
  inline?: boolean
  /** What the inline control reads, in place of the chosen type's name or "Set type". */
  inlineText?: string
  /** Names the control for a screen reader ("Gear type", "Change the type of Werner Camano"). */
  label: string
  testID?: string
}

type TypeGroup = { label: string; types: GearType[] }

function personalGearNote(gearType: GearType): string {
  return `${gearType.name} is personal gear: each paddler brings their own, so the group cannot need one.`
}

function groupByCategory(gearTypes: GearType[]): TypeGroup[] {
  const groups = new Map<string, GearType[]>()
  for (const gearType of gearTypes) {
    const label = gearType.category?.name ?? OTHER_CATEGORY
    groups.set(label, [...(groups.get(label) ?? []), gearType])
  }
  return [...groups.entries()]
    .map(([label, types]) => ({ label, types: types.sort((a, b) => a.name.localeCompare(b.name)) }))
    .sort((a, b) => {
      if (a.label === OTHER_CATEGORY) return 1
      if (b.label === OTHER_CATEGORY) return -1
      return a.label.localeCompare(b.label)
    })
}

// Picks what a piece of gear is (M44), the mobile counterpart of web's GearTypeSelect. A sheet
// rather than a dropdown, which React Native lacks: search the list, and when nothing matches,
// create the type typed. A name that already names a type returns that type, nature included.
export function GearTypePicker({
  gearTypes,
  value,
  onChange,
  shareableOnly = false,
  disabled = false,
  inline = false,
  inlineText,
  label,
  testID,
}: GearTypePickerProps) {
  const insets = useSafeAreaInsets()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [nature, setNature] = useState<GearNature>(GEAR_NATURE.SHAREABLE)
  const [created, setCreated] = useState<GearType[]>([])
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const known = [
    ...gearTypes,
    ...created.filter((extra) => !gearTypes.some((gearType) => gearType.id === extra.id)),
  ]
  const offered = shareableOnly
    ? known.filter((gearType) => gearType.nature === GEAR_NATURE.SHAREABLE)
    : known
  const chosen = known.find((gearType) => gearType.id === value) ?? null

  const search = query.trim().toLowerCase()
  const matching = search
    ? offered.filter((gearType) => gearType.name.toLowerCase().includes(search))
    : offered
  const named = known.find((gearType) => gearType.name.toLowerCase() === search)
  const namedPersonal = shareableOnly && named?.nature === GEAR_NATURE.PERSONAL ? named : null

  function close() {
    setOpen(false)
    setQuery("")
    setNature(GEAR_NATURE.SHAREABLE)
    setError(null)
  }

  function choose(gearType: GearType | null) {
    onChange(gearType)
    close()
  }

  async function create() {
    const name = query.trim()
    if (!name) return
    setCreating(true)
    setError(null)
    try {
      const gearType = await createGearType({
        name,
        nature: shareableOnly ? GEAR_NATURE.SHAREABLE : nature,
      })
      if (shareableOnly && gearType.nature !== GEAR_NATURE.SHAREABLE) {
        setError(personalGearNote(gearType))
        return
      }
      setCreated((previous) => [...previous, gearType])
      choose(gearType)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create the gear type.")
    } finally {
      setCreating(false)
    }
  }

  return (
    <>
      {inline ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={() => setOpen(true)}
          hitSlop={8}
          className="self-start"
          testID={testID}
        >
          <Text className="text-xs text-muted-foreground underline">
            {inlineText ?? chosen?.name ?? "Set type"}
          </Text>
        </Pressable>
      ) : (
        <Button
          variant="outline"
          size="sm"
          className="self-start"
          disabled={disabled}
          accessibilityLabel={label}
          onPress={() => setOpen(true)}
          testID={testID}
        >
          {chosen ? `Type: ${chosen.name}` : "Choose a type"}
        </Button>
      )}

      <Modal visible={open} animationType="slide" onRequestClose={close}>
        <View
          className="flex-1 gap-3 bg-background px-4"
          style={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }}
        >
          <Row className="items-center justify-between">
            <Text className="text-lg font-semibold text-foreground">Choose what this is</Text>
            <Button variant="ghost" size="sm" onPress={close}>
              Close
            </Button>
          </Row>
          <Input
            value={query}
            onChangeText={setQuery}
            placeholder="Search, or name a new type"
            autoFocus
          />

          {namedPersonal && (
            <Text className="text-sm text-muted-foreground">{personalGearNote(namedPersonal)}</Text>
          )}
          {search.length > 0 && !named && (
            <Stack className="gap-2">
              {!shareableOnly && (
                <Row className="flex-wrap gap-2">
                  <Chip
                    active={nature === GEAR_NATURE.SHAREABLE}
                    onPress={() => setNature(GEAR_NATURE.SHAREABLE)}
                  >
                    Shareable
                  </Chip>
                  <Chip
                    active={nature === GEAR_NATURE.PERSONAL}
                    onPress={() => setNature(GEAR_NATURE.PERSONAL)}
                  >
                    Personal
                  </Chip>
                </Row>
              )}
              <Button
                variant="cta"
                size="sm"
                className="self-start"
                disabled={creating}
                onPress={() => void create()}
              >
                {`Create "${query.trim()}"`}
              </Button>
            </Stack>
          )}
          {error && <Text className="text-sm text-destructive">{error}</Text>}

          <ScrollView contentContainerClassName="gap-2 pb-4" keyboardShouldPersistTaps="handled">
            {!search && (
              <Pressable
                accessibilityRole="button"
                onPress={() => choose(null)}
                className="rounded-md px-2 py-2 active:bg-muted"
              >
                <Text className="text-base text-muted-foreground">No type</Text>
              </Pressable>
            )}
            {groupByCategory(matching).map((group) => (
              <Stack key={group.label} className="gap-1">
                <SectionLabel testID="type-group" className="pt-2">
                  {group.label}
                </SectionLabel>
                {group.types.map((gearType) => (
                  <Pressable
                    key={gearType.id ?? gearType.slug}
                    accessibilityRole="button"
                    accessibilityState={{ selected: gearType.id === value }}
                    onPress={() => choose(gearType)}
                    className="rounded-md px-2 py-2 active:bg-muted"
                  >
                    <Text
                      className={
                        gearType.id === value
                          ? "text-base font-semibold text-foreground"
                          : "text-base text-foreground"
                      }
                    >
                      {gearType.name}
                    </Text>
                  </Pressable>
                ))}
              </Stack>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  )
}
