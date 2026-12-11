import { useState } from "react"

import type { Logistics, LogisticsFields } from "@shared/dtos/logistics"

import { useEditableSave } from "../ui/editable-card"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Stack } from "../ui/layout"

type ShoreContact = Pick<
  Logistics,
  "shoreContactName" | "shoreContactPhone" | "shoreContactEmail" | "shoreContactRelationship"
>

type Values = Required<{ [K in keyof LogisticsFields as K extends `shoreContact${string}` ? K : never]: string }>

function toValues(contact: ShoreContact | null): Values {
  return {
    shoreContactName: contact?.shoreContactName ?? "",
    shoreContactPhone: contact?.shoreContactPhone ?? "",
    shoreContactEmail: contact?.shoreContactEmail ?? "",
    shoreContactRelationship: contact?.shoreContactRelationship ?? "",
  }
}

// Who is told if the group does not check in: the person the missed-checkpoint alert emails.
// Every field is sent, an emptied one as "" (saveShoreContact turns it into the server's way of
// clearing), so a detail can be removed as well as changed. The shared schema is the validation.
// The fields of the card that edits the contact: its Save sends `onSave` what they hold.
export function ShoreContactFields({
  initial,
  onSave,
}: {
  initial: ShoreContact | null
  onSave: (fields: LogisticsFields) => Promise<void>
}) {
  const [values, setValues] = useState<Values>(() => toValues(initial))

  function set(key: keyof Values, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  useEditableSave(() =>
    onSave({
      shoreContactName: values.shoreContactName.trim(),
      shoreContactPhone: values.shoreContactPhone.trim(),
      shoreContactEmail: values.shoreContactEmail.trim(),
      shoreContactRelationship: values.shoreContactRelationship.trim(),
    }),
  )

  return (
    <Stack className="gap-3">
      <Stack className="gap-1.5">
        <Label>Name</Label>
        <Input
          value={values.shoreContactName}
          onChangeText={(v) => set("shoreContactName", v)}
          placeholder="Name"
          maxLength={200}
        />
      </Stack>
      <Stack className="gap-1.5">
        <Label>Phone</Label>
        <Input
          value={values.shoreContactPhone}
          onChangeText={(v) => set("shoreContactPhone", v)}
          placeholder="Phone"
          keyboardType="phone-pad"
          maxLength={20}
        />
      </Stack>
      <Stack className="gap-1.5">
        <Label>Email</Label>
        <Input
          value={values.shoreContactEmail}
          onChangeText={(v) => set("shoreContactEmail", v)}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
        />
      </Stack>
      <Stack className="gap-1.5">
        <Label>Relationship</Label>
        <Input
          value={values.shoreContactRelationship}
          onChangeText={(v) => set("shoreContactRelationship", v)}
          placeholder="Partner, family, friend…"
          maxLength={100}
        />
      </Stack>
    </Stack>
  )
}
