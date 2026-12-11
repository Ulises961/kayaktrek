"use client"

import { useState, useTransition } from "react"
import { cn } from "@/lib/utils"
import { GEAR_NATURE, type GearNature, type GearType } from "@/lib/dtos/gear-type"
import { createGearType } from "@/lib/inventory/gear-type-actions"
import { NativeSelect } from "@/components/common/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

const NEW_TYPE = "__new__"
const OTHER_CATEGORY = "Other"

interface GearTypeSelectProps {
  gearTypes: GearType[]
  /** The chosen type's id, or "" for none. */
  value: string
  onChange: (gearTypeId: string) => void
  /** A group requirement's type: personal types are left out and a new type is shareable. */
  shareableOnly?: boolean
  disabled?: boolean
  className?: string
  "aria-label": string
}

type TypeGroup = { label: string; types: GearType[] }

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

// Picks what a piece of gear is (M44), or names a new kind. A name that already names a type
// returns that type, nature included, so "new" can turn out to be an existing one.
export function GearTypeSelect({
  gearTypes,
  value,
  onChange,
  shareableOnly = false,
  disabled = false,
  className,
  "aria-label": ariaLabel,
}: GearTypeSelectProps) {
  const [isPending, startTransition] = useTransition()
  const [created, setCreated] = useState<GearType[]>([])
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState("")
  const [nature, setNature] = useState<GearNature>(GEAR_NATURE.SHAREABLE)
  const [error, setError] = useState<string | null>(null)

  const known = [
    ...gearTypes,
    ...created.filter((extra) => !gearTypes.some((type) => type.id === extra.id)),
  ]
  const offered = shareableOnly
    ? known.filter((type) => type.nature === GEAR_NATURE.SHAREABLE)
    : known

  function closeCreating() {
    setCreating(false)
    setName("")
    setNature(GEAR_NATURE.SHAREABLE)
    setError(null)
  }

  function handleCreate() {
    const trimmed = name.trim()
    if (!trimmed) return
    setError(null)
    startTransition(async () => {
      const result = await createGearType({
        name: trimmed,
        nature: shareableOnly ? GEAR_NATURE.SHAREABLE : nature,
      })
      if (!result.success) {
        setError(result.error)
        return
      }
      const gearType = result.gearType
      if (shareableOnly && gearType.nature !== GEAR_NATURE.SHAREABLE) {
        setError(
          `${gearType.name} is personal gear: each paddler brings their own, so the group cannot need one.`,
        )
        return
      }
      setCreated((previous) => [...previous, gearType])
      closeCreating()
      onChange(gearType.id ?? "")
    })
  }

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <NativeSelect
        aria-label={ariaLabel}
        value={creating ? NEW_TYPE : value}
        disabled={disabled || isPending}
        onChange={(event) => {
          if (event.target.value === NEW_TYPE) setCreating(true)
          else {
            closeCreating()
            onChange(event.target.value)
          }
        }}
      >
        <option value="">No type</option>
        {groupByCategory(offered).map((group) => (
          <optgroup key={group.label} label={group.label}>
            {group.types.map((gearType) => (
              <option key={gearType.id} value={gearType.id}>
                {gearType.name}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={NEW_TYPE}>New type…</option>
      </NativeSelect>

      {creating && (
        // Not a <form>: this sits inside the add-gear and add-requirement forms.
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Input
            aria-label="New type name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                handleCreate()
              }
            }}
            placeholder="e.g. throw bag"
            disabled={isPending}
            className="sm:max-w-[12rem]"
          />
          {!shareableOnly && (
            <NativeSelect
              aria-label="Nature"
              value={nature}
              onChange={(event) => setNature(event.target.value as GearNature)}
              disabled={isPending}
              className="sm:w-auto"
            >
              <option value={GEAR_NATURE.SHAREABLE}>Shareable — can be lent to the group</option>
              <option value={GEAR_NATURE.PERSONAL}>Personal — stays on my own kit</option>
            </NativeSelect>
          )}
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              disabled={isPending || !name.trim()}
              onClick={handleCreate}
            >
              Create type
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isPending}
              onClick={closeCreating}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  )
}
