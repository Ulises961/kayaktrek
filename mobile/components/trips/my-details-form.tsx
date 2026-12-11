import { useState } from "react"

import { type FloatPlanField } from "@mobile/lib/trips/pending-float-plan"

import { useEditableSave } from "../ui/editable-card"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Stack } from "../ui/layout"
import { SectionLabel } from "../ui/section-label"

/** What `MyDetailsFields` hands to `onSave`: the length a number, an emptied field `null`. */
export type MyDetailsFieldsValues = Record<FloatPlanField, string | number | null>

type Values = Record<FloatPlanField, string>

const FIELDS: { field: FloatPlanField; label: string; keyboard?: "numeric" | "phone-pad" }[] = [
  { field: "vesselMake", label: "Make" },
  { field: "vesselModel", label: "Model" },
  { field: "vesselLengthCm", label: "Length (cm)", keyboard: "numeric" },
  { field: "vesselColorPrimary", label: "Main colour" },
  { field: "vesselColorSecondary", label: "Second colour" },
  { field: "emergencyContactName", label: "Name" },
  { field: "emergencyContactPhone", label: "Phone", keyboard: "phone-pad" },
  { field: "emergencyContactRelationship", label: "Relationship" },
]

const VESSEL_FIELDS = FIELDS.slice(0, 5)
const EMERGENCY_FIELDS = FIELDS.slice(5)

function toValues(details: Partial<MyDetailsFieldsValues>): Values {
  return Object.fromEntries(
    FIELDS.map(({ field }) => [field, details[field] == null ? "" : String(details[field])]),
  ) as Values
}

// The fields of the card that edits a paddler's own vessel and emergency contact (M9d WP7): its
// Save sends `onSave` what they hold, an emptied field as null so the detail is removed.
export function MyDetailsFields({
  initial,
  onSave,
}: {
  initial: Partial<MyDetailsFieldsValues>
  onSave: (details: MyDetailsFieldsValues) => Promise<void>
}) {
  const [values, setValues] = useState<Values>(() => toValues(initial))

  useEditableSave(() => {
    const length = values.vesselLengthCm.trim()
    if (length && !/^\d+$/.test(length)) throw new Error("Length is in whole centimetres.")
    const details = Object.fromEntries(
      FIELDS.map(({ field }) => {
        const text = values[field].trim()
        return [field, field === "vesselLengthCm" ? (text ? Number(text) : null) : text || null]
      }),
    ) as MyDetailsFieldsValues
    return onSave(details)
  })

  function renderField({ field, label, keyboard }: (typeof FIELDS)[number]) {
    return (
      <Stack key={field} className="gap-1">
        <Label>{label}</Label>
        <Input
          value={values[field]}
          onChangeText={(text) => setValues((current) => ({ ...current, [field]: text }))}
          keyboardType={keyboard}
          testID={`details-${field}`}
        />
      </Stack>
    )
  }

  return (
    <Stack className="gap-3">
      <SectionLabel>Vessel</SectionLabel>
      {VESSEL_FIELDS.map(renderField)}
      <SectionLabel>Emergency contact</SectionLabel>
      {EMERGENCY_FIELDS.map(renderField)}
    </Stack>
  )
}
