import { useState } from "react"

import type { TripFields } from "@shared/dtos/trip"
import { endDateAfterStartChange } from "@shared/trips/format"
import { todayIso } from "@shared/utils/date"

import { Button } from "../ui/button"
import { DateField } from "../ui/date-field"
import { Input } from "../ui/input"
import { Label } from "../ui/label"
import { Row, Stack } from "../ui/layout"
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

// The trip's own details: where, when and a note. Difficulty is derived from the
// itinerary on the server, and the route is built on the itinerary screen, so
// neither is asked for here. Dates are chosen from the phone's calendar dialog.
export function TripForm({
  submitLabel,
  submitting,
  error,
  onSubmit,
  initial,
  onCancel,
}: {
  submitLabel: string
  submitting: boolean
  error: string | null
  onSubmit: (fields: TripFields) => void
  /** The trip being edited. Absent for a new one. */
  initial?: TripFields
  onCancel?: () => void
}) {
  const [values, setValues] = useState<TripFormValues>(() => toValues(initial))
  const [missingEnd, setMissingEnd] = useState(false)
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
    setMissingEnd(false)
  }

  function submit() {
    // A trip that had an end and has lost it to a later start must be given its new one:
    // sending the start alone would be checked against the old end and refused.
    if (initial?.dateTo && !values.dateTo) {
      setMissingEnd(true)
      return
    }
    setMissingEnd(false)
    onSubmit(toTripFields(values, editing))
  }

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
          onChange={(iso) => {
            set("dateTo", iso)
            setMissingEnd(false)
          }}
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
      {(missingEnd || error) && (
        <Text className="text-sm text-destructive" testID="trip-form-error">
          {missingEnd ? "Choose the new end date." : error}
        </Text>
      )}
      <Row className="gap-2">
        {onCancel && (
          <Button variant="outline" className="flex-1" disabled={submitting} onPress={onCancel} testID="trip-form-cancel">
            Cancel
          </Button>
        )}
        {/* Structure for both create and edit: the "New trip" that opens the create form is
            the CTA, as on web. */}
        <Button
          className="flex-1"
          disabled={submitting}
          onPress={submit}
          testID="trip-form-submit"
        >
          {submitting ? "Saving…" : submitLabel}
        </Button>
      </Row>
    </Stack>
  )
}
