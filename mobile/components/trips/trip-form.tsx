import { useState } from "react"

import type { TripFields } from "@shared/dtos/trip"
import { endDateAfterStartChange } from "@shared/trips/format"
import { todayIso } from "@shared/utils/date"

import { Button } from "../ui/button"
import { DateField } from "../ui/date-field"
import { useEditableSave } from "../ui/editable-card"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Stack } from "../ui/layout"
import { Text } from "../ui/text"

type TripFormValues = {
  destination: string
  description: string
  dateFrom: string | null
  dateTo: string | null
}

const EMPTY: TripFormValues = { destination: "", description: "", dateFrom: null, dateTo: null }

function toValues(initial: TripFields | undefined): TripFormValues {
  if (!initial) return EMPTY
  return {
    destination: initial.destination ?? "",
    description: initial.description ?? "",
    dateFrom: initial.dateFrom || null,
    dateTo: initial.dateTo || null,
  }
}

// Blank text becomes absent, not "": TripFieldsSchema's optional branches see nothing rather
// than an empty value, as the log form does. Editing is the one place a blank must travel: an
// emptied description has to clear what is stored, so it goes as "". Dates never go blank (the
// server refuses an empty date), so an unset one is simply not sent. The schema itself
// (createTrip and updateTrip parse it) is the validation; this only trims.
function toTripFields(values: TripFormValues, editing: boolean): TripFields {
  const blank = editing ? "" : undefined
  return {
    destination: values.destination.trim() || blank,
    description: values.description.trim() || blank,
    dateFrom: values.dateFrom || undefined,
    dateTo: values.dateTo || undefined,
  }
}

// What the trip's fields hold while they are being filled in, for a new trip (no `initial`) or
// one being edited.
function useTripFormValues(initial?: TripFields) {
  const [values, setValues] = useState<TripFormValues>(() => toValues(initial))
  const editing = initial !== undefined

  function set<K extends keyof TripFormValues>(key: K, value: TripFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  // Moving the start past the end clears the end: postponing a trip moves the start first and
  // then chooses the end again, and the server refuses a start after the stored end.
  function setStart(iso: string) {
    setValues((prev) => ({
      ...prev,
      dateFrom: iso,
      dateTo: endDateAfterStartChange(iso, prev.dateTo) || null,
    }))
  }

  // What is sent. A trip that had an end and has lost it to a later start must be given its new
  // one: sending the start alone would be checked against the old end and refused.
  function collect(): TripFields {
    if (initial?.dateTo && !values.dateTo) throw new Error("Choose the new end date.")
    return toTripFields(values, editing)
  }

  return { values, editing, set, setStart, collect }
}

type TripFormState = ReturnType<typeof useTripFormValues>

// The trip's own details: where, when and a note. Difficulty is derived from the
// itinerary on the server, and the route is built on the itinerary screen, so
// neither is asked for here. Dates are chosen from the phone's calendar dialog.
function TripFormFields({ form }: { form: TripFormState }) {
  const { values, editing, set, setStart } = form
  return (
    <Stack className="gap-4">
      <Stack className="gap-1.5">
        <Label>Destination</Label>
        <Input
          value={values.destination}
          onChangeText={(v) => set("destination", v)}
          placeholder="e.g. Shetland"
          maxLength={200}
        />
      </Stack>
      <Stack className="gap-1.5">
        <Label>Start date</Label>
        {/* A new trip cannot start in the past; one being edited may already have. */}
        <DateField
          value={values.dateFrom}
          onChange={setStart}
          min={editing ? undefined : todayIso()}
          placeholder="Choose a start date"
          testID="trip-form-date-from"
        />
      </Stack>
      <Stack className="gap-1.5">
        <Label>End date</Label>
        <DateField
          value={values.dateTo}
          onChange={(iso) => set("dateTo", iso)}
          min={values.dateFrom ?? (editing ? undefined : todayIso())}
          placeholder="Choose an end date"
          testID="trip-form-date-to"
        />
      </Stack>
      <Stack className="gap-1.5">
        <Label>Description</Label>
        <Input
          value={values.description}
          onChangeText={(v) => set("description", v)}
          placeholder="Optional"
          multiline
          numberOfLines={4}
          maxLength={2000}
          className="h-24 py-2"
        />
      </Stack>
    </Stack>
  )
}

/** The fields of an existing trip, for the card that edits it: its Save sends `onSave` what they hold. */
export function TripEditFields({
  initial,
  onSave,
}: {
  initial: TripFields
  onSave: (fields: TripFields) => Promise<void>
}) {
  const form = useTripFormValues(initial)
  useEditableSave(() => onSave(form.collect()))
  return <TripFormFields form={form} />
}

/** The form for a new trip, with its own button: there is no card to hold one yet. */
export function TripForm({
  submitLabel,
  submitting,
  error,
  onSubmit,
}: {
  submitLabel: string
  submitting: boolean
  error: string | null
  onSubmit: (fields: TripFields) => void
}) {
  const form = useTripFormValues()
  return (
    <Stack className="gap-4">
      <TripFormFields form={form} />
      {error && (
        <Text className="text-sm text-destructive" testID="trip-form-error">
          {error}
        </Text>
      )}
      {/* Structure, not CTA: the New trip that opened this form was the CTA, as on web. */}
      <Button
        disabled={submitting}
        onPress={() => onSubmit(form.collect())}
        testID="trip-form-submit"
      >
        {submitting ? "Saving…" : submitLabel}
      </Button>
    </Stack>
  )
}
