import { useState } from "react"

import {
  ShuttleVehicleFieldsSchema,
  type ShuttleVehicle,
  type ShuttleVehicleFields,
} from "@shared/dtos/shuttle-vehicle"

import { Button } from "../ui/button"
import { readableFailure, useEditableSave } from "../ui/editable-card"
import { Input } from "../ui/input"
import { Row, Stack } from "../ui/layout"
import { Text } from "../ui/text"

type Values = {
  vehicleDescription: string
  driverName: string
  seatsAvailable: string
  kayakSpots: string
  pickupPoint: string
}

function toValues(vehicle: ShuttleVehicle | undefined): Values {
  return {
    vehicleDescription: vehicle?.vehicleDescription ?? "",
    driverName: vehicle?.driverName ?? "",
    seatsAvailable: vehicle?.seatsAvailable != null ? String(vehicle.seatsAvailable) : "",
    kayakSpots: vehicle?.kayakSpots != null ? String(vehicle.kayakSpots) : "",
    pickupPoint: vehicle?.pickupPoint ?? "",
  }
}

// What a vehicle's fields hold while they are being filled in, for a new vehicle (no `vehicle`)
// or a saved one being edited.
function useVehicleForm(vehicle?: ShuttleVehicle) {
  const [values, setValues] = useState<Values>(() => toValues(vehicle))
  const editing = vehicle !== undefined

  function set(key: keyof Values, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }))
  }

  // What is sent, checked by the same schema web's form uses. An emptied field travels as "" (a
  // count as null) when a saved vehicle is edited, because that is how a detail is removed; for
  // a new vehicle it is left out.
  function collect(): ShuttleVehicleFields {
    const blank = editing ? "" : undefined
    const noCount = editing ? null : undefined
    return ShuttleVehicleFieldsSchema.parse({
      vehicleDescription: values.vehicleDescription.trim() || blank,
      driverName: values.driverName.trim() || blank,
      seatsAvailable: values.seatsAvailable ? Number(values.seatsAvailable) : noCount,
      kayakSpots: values.kayakSpots ? Number(values.kayakSpots) : noCount,
      pickupPoint: values.pickupPoint.trim() || blank,
    })
  }

  return { values, set, collect }
}

type VehicleFormState = ReturnType<typeof useVehicleForm>

function VehicleFormFields({ form }: { form: VehicleFormState }) {
  const { values, set } = form
  return (
    <Stack className="gap-3">
      <Input
        placeholder="Vehicle (e.g. Silver van)"
        value={values.vehicleDescription}
        onChangeText={(v) => set("vehicleDescription", v)}
      />
      <Input placeholder="Driver name (optional)" value={values.driverName} onChangeText={(v) => set("driverName", v)} />
      <Row className="gap-2">
        <Input
          className="flex-1"
          placeholder="Seats"
          keyboardType="number-pad"
          value={values.seatsAvailable}
          onChangeText={(v) => set("seatsAvailable", v)}
        />
        <Input
          className="flex-1"
          placeholder="Kayak spots"
          keyboardType="number-pad"
          value={values.kayakSpots}
          onChangeText={(v) => set("kayakSpots", v)}
        />
      </Row>
      <Input
        placeholder="Pickup point (optional)"
        value={values.pickupPoint}
        onChangeText={(v) => set("pickupPoint", v)}
      />
    </Stack>
  )
}

/** The fields of a saved vehicle, for the card that edits it: its Save sends `onSave` what they hold. */
export function VehicleEditFields({
  vehicle,
  onSave,
}: {
  vehicle: ShuttleVehicle
  onSave: (fields: ShuttleVehicleFields) => Promise<void>
}) {
  const form = useVehicleForm(vehicle)
  useEditableSave(() => onSave(form.collect()))
  return <VehicleFormFields form={form} />
}

/** The form for a new vehicle, with its own buttons: there is no card to hold one yet. */
export function VehicleAddForm({
  submitting,
  error,
  onSubmit,
  onCancel,
}: {
  submitting: boolean
  error: string | null
  onSubmit: (fields: ShuttleVehicleFields) => void
  onCancel: () => void
}) {
  const form = useVehicleForm()
  const [invalid, setInvalid] = useState<string | null>(null)

  function submit() {
    try {
      const fields = form.collect()
      setInvalid(null)
      onSubmit(fields)
    } catch (caught) {
      setInvalid(readableFailure(caught, "Check the vehicle's details."))
    }
  }

  const shown = invalid ?? error
  return (
    <Stack className="gap-3">
      <VehicleFormFields form={form} />
      {shown && (
        <Text className="text-sm text-destructive" testID="vehicle-add-error">
          {shown}
        </Text>
      )}
      <Row className="gap-2">
        <Button className="flex-1" disabled={submitting} onPress={submit} testID="vehicle-add-submit">
          Add vehicle
        </Button>
        <Button variant="outline" onPress={onCancel}>
          Cancel
        </Button>
      </Row>
    </Stack>
  )
}
