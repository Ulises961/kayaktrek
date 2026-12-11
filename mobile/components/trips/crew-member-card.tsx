import { useState, type ReactNode } from "react"

import { formatPaddlerName } from "@shared/user/format"
import { formatDayDate } from "@shared/utils/date"

import { MUTATION_ENTITY, MUTATION_OPERATION, enqueueMutation } from "../../lib/db/mutation-queue"
import { requestPush } from "../../lib/db/push-pending"
import { Avatar } from "../ui/avatar"
import { Badge } from "../ui/badge"
import { EditableCard, useEditableSave } from "../ui/editable-card"
import { Input } from "../ui/input"
import { Stack } from "../ui/layout"
import { Text } from "../ui/text"

type CrewMember = {
  id?: string | null
  role: string
  user: { name: string; surname?: string | null; username?: string | null }
  leftAt?: string | null
  leftNote?: string | null
  departureUnsent: boolean
}

/**
 * A paddler on the Crew tab (M43). The leader's changes to someone else's membership sit
 * behind the card's pencil, and which change depends on the trip, so two that sound alike
 * never appear together:
 *
 * - while the trip is planned (`mayRemove`), **Remove from trip**: they come off the crew,
 *   the float plan and the trip itself. Asked first; it needs a connection.
 * - while it is under way (`mayRecordDeparture`), **Record departure** (M9d WP5): injury,
 *   evacuation, picked up by the support boat. They stay on the float plan, marked as off the
 *   water, so the shore contact still knows who was out there. Queued, so it works offline.
 *
 * Nobody is removed from a trip under way: they would vanish from the float plan the shore
 * contact is reading. Leaving a trip yourself is not here either; it is the Details tab's.
 */
export function CrewMemberCard({
  tripId,
  member,
  mayRemove,
  mayRecordDeparture,
  onRemove,
}: {
  tripId: string
  member: CrewMember
  mayRemove: boolean
  mayRecordDeparture: boolean
  onRemove: () => Promise<void>
}) {
  const name = formatPaddlerName(member.user)
  const memberId = member.id
  let departureForm: ReactNode = undefined
  if (memberId && mayRecordDeparture) {
    departureForm = member.leftAt ? (
      <UndoDepartureFields tripId={tripId} memberId={memberId} name={name} leftAt={member.leftAt} />
    ) : (
      <DepartureFields tripId={tripId} memberId={memberId} name={name} />
    )
  }

  return (
    <EditableCard
      testID={`crew-${memberId}`}
      title={name}
      leading={<Avatar name={member.user.name} surname={member.user.surname} size={36} />}
      accessory={
        <Badge variant={member.role === "leader" ? "default" : "secondary"}>
          {member.role === "leader" ? "Leader" : "Crew"}
        </Badge>
      }
      editLabel={`Edit ${name}`}
      canEdit={Boolean(memberId) && (mayRemove || mayRecordDeparture)}
      form={departureForm}
      saveLabel={member.leftAt ? "Undo departure" : "Record departure"}
      onDelete={mayRemove ? onRemove : undefined}
      deleteLabel="Remove from trip"
      deleteConfirmation={{
        title: `Remove ${name} from the trip?`,
        message: "They come off the crew and the float plan, and can no longer open the trip. You can invite them again.",
        confirm: "Remove",
      }}
    >
      {member.leftAt ? <DepartureStatus member={member} /> : null}
    </EditableCard>
  )
}

function DepartureStatus({ member }: { member: CrewMember }) {
  return (
    <Stack className="gap-1">
      <Text className="text-xs font-medium text-sunset-600">
        {`Left the trip ${formatDayDate(member.leftAt)}${member.departureUnsent ? " (recorded here, not sent yet)" : ""}`}
      </Text>
      {member.leftNote && <Text className="text-xs text-muted-foreground">{member.leftNote}</Text>}
    </Stack>
  )
}

// Queued like every offline change, then sent at once if there is signal.
async function queueDeparture(
  tripId: string,
  memberId: string,
  operation: "create" | "delete",
  payload: Record<string, unknown>,
) {
  await enqueueMutation({
    entityType: MUTATION_ENTITY.CREW_DEPARTURE,
    operation: operation === "create" ? MUTATION_OPERATION.CREATE : MUTATION_OPERATION.DELETE,
    entityId: memberId,
    payload: { tripId, ...payload },
  })
  requestPush()
}

function DepartureFields({ tripId, memberId, name }: { tripId: string; memberId: string; name: string }) {
  const [note, setNote] = useState("")
  useEditableSave(() => {
    const trimmed = note.trim()
    return queueDeparture(tripId, memberId, "create", trimmed ? { note: trimmed } : {})
  })

  return (
    <Stack className="gap-2">
      <Text className="text-sm text-muted-foreground">
        {`Record that ${name} has left the water. They stay on the float plan, marked as off the water, so the shore contact knows who is still out there.`}
      </Text>
      <Input
        value={note}
        onChangeText={setNote}
        placeholder="Why and where (optional)"
        testID={`departure-note-${memberId}`}
      />
    </Stack>
  )
}

function UndoDepartureFields({
  tripId,
  memberId,
  name,
  leftAt,
}: {
  tripId: string
  memberId: string
  name: string
  leftAt: string
}) {
  useEditableSave(() => queueDeparture(tripId, memberId, "delete", {}))

  return (
    <Text className="text-sm text-muted-foreground">
      {`${name} is recorded as off the water since ${formatDayDate(leftAt)}. Undo it if that was a mistake: they go back on the water.`}
    </Text>
  )
}
