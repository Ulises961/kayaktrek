import { XIcon } from "lucide-react-native"
import { useState } from "react"

import {
  TRAVEL_DOCUMENT_TYPES,
  TravelDocumentFieldsSchema,
  type TravelDocument,
  type TravelDocumentFields,
  type TravelDocumentType,
} from "@shared/dtos/travel-document"
import { palette } from "@shared/tokens"

import { DOCUMENT_TYPE_LABEL } from "@mobile/lib/logistics/document-type-labels"

import { Button } from "../ui/button"
import { Chip } from "../ui/chip"
import { DateField } from "../ui/date-field"
import { readableFailure, useEditableSave } from "../ui/editable-card"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Row, Stack } from "../ui/layout"
import { Text } from "../ui/text"

type Values = {
  type: TravelDocumentType
  name: string
  date: string | null
  expiryDate: string | null
  confirmationNumber: string
  url: string
  notes: string
}

function toValues(document: TravelDocument | undefined): Values {
  return {
    type: document?.type ?? "accommodation",
    name: document?.name ?? "",
    date: document?.date || null,
    expiryDate: document?.expiryDate || null,
    confirmationNumber: document?.confirmationNumber ?? "",
    url: document?.url ?? "",
    notes: document?.notes ?? "",
  }
}

// What a document's fields hold while they are being filled in, for a new document (no `document`)
// or a saved one being edited.
function useDocumentForm(document?: TravelDocument) {
  const [values, setValues] = useState<Values>(() => toValues(document))
  const editing = document !== undefined

  function set<K extends keyof Values>(key: K, value: Values[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  // What is sent, checked by the same schema web's form uses. A blank travels as "" when a saved
  // document is edited, because that is how a detail is removed; for a new document it is left out.
  function collect(): TravelDocumentFields {
    const blank = editing ? "" : undefined
    return TravelDocumentFieldsSchema.parse({
      type: values.type,
      name: values.name.trim(),
      date: values.date ?? blank,
      expiryDate: values.expiryDate ?? blank,
      confirmationNumber: values.confirmationNumber.trim() || blank,
      url: values.url.trim() || blank,
      notes: values.notes.trim() || blank,
    })
  }

  return { values, set, collect }
}

type DocumentFormState = ReturnType<typeof useDocumentForm>

// A date with a control to take it away again: a calendar dialog can only choose one.
function ClearableDate({
  label,
  clearLabel,
  testID,
  value,
  min,
  onChange,
  onClear,
}: {
  label: string
  clearLabel: string
  testID: string
  value: string | null
  min?: string
  onChange: (iso: string) => void
  onClear: () => void
}) {
  return (
    <Stack className="gap-1.5">
      <Label>{label}</Label>
      <Row className="items-center gap-1">
        <DateField
          className="flex-1"
          value={value}
          onChange={onChange}
          min={min}
          placeholder="Optional"
          testID={testID}
        />
        {value && (
          <Button
            variant="ghost"
            size="icon-sm"
            accessibilityLabel={clearLabel}
            onPress={onClear}
            icon={<XIcon size={14} color={palette.ocean700} />}
          />
        )}
      </Row>
    </Stack>
  )
}

function DocumentFormFields({ form }: { form: DocumentFormState }) {
  const { values, set } = form
  return (
    <Stack className="gap-3">
      <Row className="flex-wrap gap-2">
        {TRAVEL_DOCUMENT_TYPES.map((type) => (
          <Chip key={type} active={values.type === type} onPress={() => set("type", type)}>
            {DOCUMENT_TYPE_LABEL[type]}
          </Chip>
        ))}
      </Row>
      <Input placeholder="Name (e.g. Ferry booking)" value={values.name} onChangeText={(v) => set("name", v)} />
      <ClearableDate
        label="Date"
        clearLabel="Clear the date"
        testID="document-form-date"
        value={values.date}
        onChange={(iso) => set("date", iso)}
        onClear={() => set("date", null)}
      />
      <ClearableDate
        label="Expires"
        clearLabel="Clear the expiry date"
        testID="document-form-expiry"
        value={values.expiryDate}
        min={values.date ?? undefined}
        onChange={(iso) => set("expiryDate", iso)}
        onClear={() => set("expiryDate", null)}
      />
      <Input
        placeholder="Confirmation number (optional)"
        value={values.confirmationNumber}
        onChangeText={(v) => set("confirmationNumber", v)}
      />
      <Input placeholder="Booking link (optional)" value={values.url} onChangeText={(v) => set("url", v)} />
      <Input
        placeholder="Notes (optional)"
        value={values.notes}
        onChangeText={(v) => set("notes", v)}
        multiline
        numberOfLines={3}
        className="h-20 py-2"
      />
    </Stack>
  )
}

/** The fields of a saved document, for the card that edits it: its Save sends `onSave` what they hold. */
export function DocumentEditFields({
  document,
  onSave,
}: {
  document: TravelDocument
  onSave: (fields: TravelDocumentFields) => Promise<void>
}) {
  const form = useDocumentForm(document)
  useEditableSave(() => onSave(form.collect()))
  return <DocumentFormFields form={form} />
}

/** The form for a new document, with its own buttons: there is no card to hold one yet. */
export function DocumentAddForm({
  submitting,
  error,
  onSubmit,
  onCancel,
}: {
  submitting: boolean
  error: string | null
  onSubmit: (fields: TravelDocumentFields) => void
  onCancel: () => void
}) {
  const form = useDocumentForm()
  const [invalid, setInvalid] = useState<string | null>(null)

  function submit() {
    try {
      const fields = form.collect()
      setInvalid(null)
      onSubmit(fields)
    } catch (caught) {
      setInvalid(readableFailure(caught, "Check the document's details."))
    }
  }

  const shown = invalid ?? error
  return (
    <Stack className="gap-3">
      <DocumentFormFields form={form} />
      {shown && (
        <Text className="text-sm text-destructive" testID="document-add-error">
          {shown}
        </Text>
      )}
      <Row className="gap-2">
        <Button
          className="flex-1"
          disabled={!form.values.name.trim() || submitting}
          onPress={submit}
          testID="document-add-submit"
        >
          Add document
        </Button>
        <Button variant="outline" onPress={onCancel}>
          Cancel
        </Button>
      </Row>
    </Stack>
  )
}
