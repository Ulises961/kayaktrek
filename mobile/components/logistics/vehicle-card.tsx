import { UserIcon } from "lucide-react-native"

import type { ShuttleVehicle, ShuttleVehicleFields } from "@shared/dtos/shuttle-vehicle"

import { Badge } from "@mobile/components/ui/badge"
import { Button } from "@mobile/components/ui/button"
import { EditableCard } from "@mobile/components/ui/editable-card"
import { Row } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { deleteShuttleVehicle, updateShuttleVehicle } from "@mobile/lib/logistics/actions"

import { VehicleEditFields } from "./vehicle-form"

// A shuttle vehicle as the Logistics tab shows it (M43): read-only, with the pencil of an
// EditableCard for whoever may change it (`canManage`: the trip's leader, or whoever arranged
// the vehicle) while there is a connection. Delete is in the form. Joining and leaving a vehicle
// are not edits of it, so they stay on the card for any member. `onSaved` has the screen fetch the
// vehicles again, as the server does not send the saved one back; `onDeleted` hands over its id.
export function VehicleCard({
  vehicle,
  canManage,
  online,
  canJoin,
  busy,
  passengerName,
  canRemovePassenger,
  onJoin,
  onLeave,
  onSaved,
  onDeleted,
}: {
  vehicle: ShuttleVehicle
  canManage: boolean
  online: boolean
  canJoin: boolean
  busy: boolean
  passengerName: (tripMemberId: string) => string
  canRemovePassenger: (tripMemberId: string) => boolean
  onJoin: () => void
  onLeave: (tripMemberId: string) => void
  onSaved: () => Promise<void>
  onDeleted: (vehicleId: string) => void
}) {
  const { id, vehicleDescription, driverName, seatsAvailable, kayakSpots, pickupPoint, passengers } = vehicle
  const title = vehicleDescription ?? "Vehicle"

  async function save(fields: ShuttleVehicleFields) {
    if (!id) return
    await updateShuttleVehicle(id, fields)
    await onSaved()
  }

  async function remove() {
    if (!id) return
    await deleteShuttleVehicle(id)
    onDeleted(id)
  }

  return (
    <EditableCard
      testID={`vehicle-${id}`}
      title={title}
      editLabel={`Edit ${title}`}
      canEdit={canManage && online && !!id}
      form={<VehicleEditFields vehicle={vehicle} onSave={save} />}
      onDelete={remove}
      deleteConfirmation={{ title: `Delete ${title}?`, message: "The vehicle is removed for everyone on the trip." }}
    >
      <Text className="text-xs text-muted-foreground">Driver: {driverName ?? "Not set"}</Text>
      <Text className="text-xs text-muted-foreground">
        {passengers.length}
        {seatsAvailable != null ? `/${seatsAvailable}` : ""} seats
        {kayakSpots != null ? ` · ${kayakSpots} kayak spots` : ""}
      </Text>
      {pickupPoint && <Text className="text-xs text-muted-foreground">Pickup: {pickupPoint}</Text>}
      {passengers.length > 0 && (
        <Row className="flex-wrap gap-1 pt-1">
          {passengers.map((passenger) => (
            <Badge key={passenger.tripMemberId} variant="secondary">
              <Row className="items-center gap-1">
                <UserIcon size={10} />
                <Text className="text-xs text-secondary-foreground">{passengerName(passenger.tripMemberId)}</Text>
                {canRemovePassenger(passenger.tripMemberId) && id && (
                  <Text onPress={() => onLeave(passenger.tripMemberId)} className="text-xs text-secondary-foreground">
                    {" ✕"}
                  </Text>
                )}
              </Row>
            </Badge>
          ))}
        </Row>
      )}
      {canJoin && (
        <Row className="justify-end pt-1">
          <Button variant="outline" size="sm" disabled={busy} onPress={onJoin}>
            Join
          </Button>
        </Row>
      )}
    </EditableCard>
  )
}
