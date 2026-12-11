import { UserAvatar } from "@/components/common/user-avatar"
import { ListRow } from "@/components/common/list-row"
import { RemoveMemberButton } from "@/components/trips/remove-member-button"
import { cn } from "@/lib/utils"
import type { TripMember } from "@/lib/dtos/trip-member"
import { formatPaddlerName } from "@/lib/user/format"

const roleStyles: Record<"leader" | "crew", string> = {
  leader: "bg-primary/10 text-primary border border-primary/20",
  crew: "bg-secondary text-secondary-foreground border border-border",
}

const roleLabel: Record<"leader" | "crew", string> = {
  leader: "Leader",
  crew: "Crew",
}

interface CrewListProps {
  members: TripMember[]
  tripId?: string
  /** Whether the viewer may remove crew: the leader, while the trip is planned. Never the leader's own row. */
  canRemove?: boolean
  leaderId?: string
}

export function CrewList({ members, tripId, canRemove, leaderId }: CrewListProps) {
  if (members.length === 0) return null

  return (
    <ul className="flex flex-col">
      {members.map((member) => {
        const { user, role } = member
        const displayName = formatPaddlerName(user)
        const canRemoveMember = canRemove && tripId && user.id && user.id !== leaderId

        return (
          <ListRow key={member.id} className="flex items-center gap-3 py-2">
            <UserAvatar name={user.name} surname={user.surname} size="md" />
            <span className="flex-1 text-sm font-medium">{displayName}</span>
            <span
              className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", roleStyles[role])}
            >
              {roleLabel[role]}
            </span>
            {canRemoveMember && (
              <RemoveMemberButton tripId={tripId} userId={user.id!} displayName={displayName} />
            )}
          </ListRow>
        )
      })}
    </ul>
  )
}
