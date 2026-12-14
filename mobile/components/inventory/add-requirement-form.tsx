import { useState } from "react"

import { GEAR_NATURE, type GearType } from "@shared/dtos/gear-type"
import { closestGearTypes, exactGearType } from "@shared/inventory/suggest"

import { GearTypePicker } from "@mobile/components/inventory/gear-type-picker"
import { GearTypeSuggestions } from "@mobile/components/inventory/gear-type-suggestions"
import { Button } from "@mobile/components/ui/button"
import { Chip } from "@mobile/components/ui/chip"
import { Input } from "@mobile/components/ui/input"
import { Row, Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { createGearType } from "@mobile/lib/inventory/actions"

function personalNote(gearType: GearType): string {
  return `${gearType.name} is personal gear: each paddler brings their own, so the group cannot need one.`
}

// Names a new group requirement and settles what kind of gear covers it (M44): the closest types
// are proposed as the name is typed, and a name nothing matches becomes a new shareable type.
export function AddRequirementForm({
  gearTypes,
  disabled,
  onAdd,
}: {
  gearTypes: GearType[]
  disabled: boolean
  /** Resolves to whether it was added, which is when the form empties itself. */
  onAdd: (name: string, gearTypeId: string) => Promise<boolean>
}) {
  const [name, setName] = useState("")
  const [picked, setPicked] = useState<GearType | null>(null)
  const [asNew, setAsNew] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const typed = name.trim()
  const exact = exactGearType(typed, gearTypes)
  const personal = !picked && exact?.nature === GEAR_NATURE.PERSONAL ? exact : null
  const chosen = picked ?? (exact?.nature === GEAR_NATURE.SHAREABLE ? exact : null)
  const suggestions = chosen || exact ? [] : closestGearTypes(typed, gearTypes)
  // With close types on offer, adding without saying which would invent a near-duplicate.
  const undecided = !chosen && !asNew && suggestions.length > 0
  const canAdd = !disabled && !busy && typed.length > 0 && !personal && !undecided

  function rename(next: string) {
    setName(next)
    setPicked(null)
    setAsNew(false)
    setError(null)
  }

  function pick(gearType: GearType) {
    // A half-typed name is completed; a fuller one ("Sea kayak tow") is the paddler's own.
    if (gearType.name.toLowerCase().includes(typed.toLowerCase())) setName(gearType.name)
    setPicked(gearType)
    setAsNew(false)
  }

  async function add() {
    if (!canAdd) return
    setBusy(true)
    setError(null)
    try {
      const gearType = chosen ?? (await createGearType({ name: typed, nature: GEAR_NATURE.SHAREABLE }))
      if (gearType.nature !== GEAR_NATURE.SHAREABLE) {
        setError(personalNote(gearType))
        return
      }
      if (gearType.id && (await onAdd(typed, gearType.id))) rename("")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add requirement.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Stack className="gap-2">
      <Row className="gap-2">
        <Input
          className="flex-1"
          placeholder="Add a requirement"
          value={name}
          onChangeText={rename}
          editable={!disabled}
          onSubmitEditing={() => void add()}
        />
        <Button size="sm" variant="cta" disabled={!canAdd} onPress={() => void add()}>
          Add
        </Button>
      </Row>
      {chosen && <Text className="text-xs text-muted-foreground">{`Type: ${chosen.name}`}</Text>}
      {personal && <Text className="text-sm text-muted-foreground">{personalNote(personal)}</Text>}
      {suggestions.length > 0 && (
        <Row className="flex-wrap items-center gap-2">
          <GearTypeSuggestions suggestions={suggestions} disabled={disabled} onPick={pick} />
          <Chip active={asNew} disabled={disabled} onPress={() => setAsNew(true)}>
            {`New: “${typed}”`}
          </Chip>
        </Row>
      )}
      {typed.length > 0 && !chosen && !personal && suggestions.length === 0 && (
        <Row className="flex-wrap items-center gap-2">
          <Text className="text-xs text-muted-foreground">{`Adds “${typed}” as a new type.`}</Text>
          <GearTypePicker
            gearTypes={gearTypes}
            value={null}
            onChange={(gearType) => gearType && pick(gearType)}
            shareableOnly
            inline
            placeholder="Pick an existing one"
            disabled={disabled}
            label="Requirement type"
          />
        </Row>
      )}
      {error && <Text className="text-sm text-destructive">{error}</Text>}
    </Stack>
  )
}
