import { useState } from "react"

import type { Logistics, LogisticsFields } from "@shared/dtos/logistics"

import { Button } from "../ui/button"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Row, Stack } from "../ui/layout"
import { Text } from "../ui/text"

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
export function ShoreContactForm({
  initial,
  submitting,
  error,
  onSubmit,
  onCancel,
}: {
  initial: ShoreContact | null
  submitting: boolean
  error: string | null
  onSubmit: (fields: LogisticsFields) => void
  onCancel: () => void
}) {
  const [values, setValues] = useState<Values>(() => toValues(initial))

  function set(key: keyof Values, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  function submit() {
    onSubmit({
      shoreContactName: values.shoreContactName.trim(),
      shoreContactPhone: values.shoreContactPhone.trim(),
      shoreContactEmail: values.shoreContactEmail.trim(),
      shoreContactRelationship: values.shoreContactRelationship.trim(),
    })
  }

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
      {error && (
        <Text className="text-sm text-destructive" testID="shore-contact-error">
          {error}
        </Text>
      )}
      <Row className="gap-2">
        <Button variant="outline" className="flex-1" disabled={submitting} onPress={onCancel} testID="shore-contact-cancel">
          Cancel
        </Button>
        <Button variant="default" className="flex-1" disabled={submitting} onPress={submit} testID="shore-contact-submit">
          {submitting ? "Saving…" : "Save"}
        </Button>
      </Row>
    </Stack>
  )
}
