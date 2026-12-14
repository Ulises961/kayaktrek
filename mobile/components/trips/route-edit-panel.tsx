import { ArrowDownIcon, ArrowUpIcon, CalendarIcon } from "lucide-react-native"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"

import type { Day } from "@shared/dtos/day"
import { POINT_TYPE } from "@shared/dtos/point"
import { getDayColor } from "@shared/itinerary/colors"
import { palette } from "@shared/tokens"
import { formatDayDate } from "@shared/utils/date"

import { cn } from "../../lib/cn"
import { type DayStop, dayStops } from "../../lib/itinerary/route-draft"
import { type EditableRoute, movePointWithinDay, shiftDayEnd } from "../../lib/itinerary/route-edits"
import { Button } from "../ui/button"
import { Row, Stack } from "../ui/layout"
import { SectionLabel } from "../ui/section-label"
import { Text } from "../ui/text"

// The itinerary sheet in edit mode (M46): what can be done to the day chosen in the day rail,
// and to the whole trip. While the trip is being planned it also lists the day's points, to
// reorder them and to move where the day ends; those two are held as a draft until saved.
export function RouteEditPanel({
  route,
  day,
  showStops,
  dirty,
  onChange,
  onSelectPoint,
  onSave,
  onDiscard,
  onDone,
  onEditDate,
  dayActions,
  tripActions,
}: {
  /** The route as the sheet has it: the draft, or the saved route. */
  route: EditableRoute
  day: Day | null
  showStops: boolean
  dirty: boolean
  onChange: (route: EditableRoute) => void
  onSelectPoint: (pointId: string) => void
  onSave: () => void
  onDiscard: () => void
  onDone: () => void
  /** Makes the header's date the way to change it. Absent without a connection, as the server owns the days' dates. */
  onEditDate?: () => void
  dayActions?: ReactNode
  tripActions?: ReactNode
}) {
  const dayId = day?.id
  const stops = showStops && dayId ? dayStops(route, dayId) : []

  return (
    <Stack className="gap-3 px-4 pb-8 pt-3">
      <Row className="items-center justify-between gap-2">
        <Row className="min-w-0 flex-1 items-center gap-2">
          {day && (
            <>
              <View className="h-3 w-3 rounded-full" style={{ backgroundColor: getDayColor(day.dayNumber) }} />
              <Text className="text-base font-semibold">{`Day ${day.dayNumber}`}</Text>
              <DayDate day={day} onPress={onEditDate} />
            </>
          )}
        </Row>
        <Button size="sm" variant="outline" onPress={onDone}>
          Done
        </Button>
      </Row>

      {dirty && (
        <Stack className="gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3">
          <Text className="text-xs text-muted-foreground">
            Not saved yet. Save or discard before changing points on the map.
          </Text>
          <Row className="justify-end gap-2">
            <Button size="sm" variant="outline" onPress={onDiscard}>
              Discard
            </Button>
            <Button size="sm" variant="cta" onPress={onSave}>
              Save
            </Button>
          </Row>
        </Stack>
      )}

      {dayActions}

      {showStops && day && dayId && (
        <Stack className="gap-1">
          <SectionLabel>Points</SectionLabel>
          {stops.length === 0 && (
            <Text className="text-sm text-muted-foreground">
              No points yet. End the day before it earlier to hand it some, or tap the map.
            </Text>
          )}
          {stops.map((stop) => (
            <StopRow
              key={stop.point.id}
              stop={stop}
              dayNumber={day.dayNumber}
              canEndEarlier={shiftDayEnd(route, dayId, -1) !== route}
              canEndLater={shiftDayEnd(route, dayId, 1) !== route}
              onSelect={() => onSelectPoint(stop.point.id)}
              onMove={(direction) => onChange(movePointWithinDay(route, stop.point.id, direction))}
              onShiftEnd={(direction) => onChange(shiftDayEnd(route, dayId, direction))}
            />
          ))}
        </Stack>
      )}

      {tripActions}
    </Stack>
  )
}

function DayDate({ day, onPress }: { day: Day; onPress?: () => void }) {
  if (!onPress) {
    return day.date ? <Text className="text-sm text-muted-foreground">{formatDayDate(day.date)}</Text> : null
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${day.date ? "Change" : "Set"} the date of day ${day.dayNumber}`}
      onPress={onPress}
      className="min-h-10 flex-row items-center gap-1.5"
    >
      <CalendarIcon size={14} color={palette.ocean500} />
      <Text className="text-sm text-primary underline">{day.date ? formatDayDate(day.date) : "Add date"}</Text>
    </Pressable>
  )
}

function StopRow({
  stop,
  dayNumber,
  canEndEarlier,
  canEndLater,
  onSelect,
  onMove,
  onShiftEnd,
}: {
  stop: DayStop
  dayNumber: number
  canEndEarlier: boolean
  canEndLater: boolean
  onSelect: () => void
  onMove: (direction: -1 | 1) => void
  onShiftEnd: (direction: -1 | 1) => void
}) {
  const name = stop.point.name || (stop.point.type === POINT_TYPE.STOP ? "Stop" : "Waypoint")
  return (
    <Row className={cn("items-center gap-2 py-1", stop.kind === "end" && "mt-1 border-t border-border pt-2")}>
      <Text className="w-6 text-right text-xs tabular-nums text-muted-foreground">{stop.number}</Text>
      <Pressable accessibilityRole="button" onPress={onSelect} className="min-h-10 min-w-0 flex-1 justify-center">
        <Text className="text-sm" numberOfLines={1}>
          {name}
        </Text>
        {stop.kind === "start" && <Text className="text-xs text-muted-foreground">Sets off from here</Text>}
        {stop.kind === "end" && <Text className="text-xs text-primary">{`Day ${dayNumber} ends here`}</Text>}
      </Pressable>
      {stop.kind === "via" && (
        <>
          <Arrow up label={`Move ${name} up`} disabled={!stop.canMoveUp} onPress={() => onMove(-1)} />
          <Arrow label={`Move ${name} down`} disabled={!stop.canMoveDown} onPress={() => onMove(1)} />
        </>
      )}
      {stop.kind === "end" && (
        <>
          <Arrow up label={`End day ${dayNumber} a point earlier`} disabled={!canEndEarlier} onPress={() => onShiftEnd(-1)} />
          <Arrow label={`End day ${dayNumber} a point later`} disabled={!canEndLater} onPress={() => onShiftEnd(1)} />
        </>
      )}
    </Row>
  )
}

function Arrow({
  up = false,
  label,
  disabled,
  onPress,
}: {
  up?: boolean
  label: string
  disabled: boolean
  onPress: () => void
}) {
  const Icon = up ? ArrowUpIcon : ArrowDownIcon
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className={cn("h-10 w-10 items-center justify-center rounded-md border border-border", disabled && "opacity-30")}
    >
      <Icon size={16} color={palette.ocean700} />
    </Pressable>
  )
}
