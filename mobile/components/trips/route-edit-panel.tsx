import { CalendarIcon } from "lucide-react-native"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"

import type { Day } from "@shared/dtos/day"
import { getDayColor } from "@shared/itinerary/colors"
import { palette } from "@shared/tokens"
import { formatDayDate } from "@shared/utils/date"

import { dayStops } from "../../lib/itinerary/route-draft"
import { type EditableRoute, shiftDayEnd } from "../../lib/itinerary/route-edits"
import { Button } from "../ui/button"
import { Row, Stack } from "../ui/layout"
import { SectionLabel } from "../ui/section-label"
import { Text } from "../ui/text"
import { DayPoints } from "./day-points"

// The itinerary sheet in edit mode (M46): what can be done to the day chosen in the day rail,
// and to the whole trip. While the trip is being planned it also lists the day's points and
// moves where the day ends, which is held as a draft until saved.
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
          {stops.length === 0 ? (
            <Text className="text-sm text-muted-foreground">
              No points yet. Drag the end of the day before up to hand it some, or tap the map.
            </Text>
          ) : (
            <DayPoints
              key={dayId}
              stops={stops}
              dayNumber={day.dayNumber}
              onSelectPoint={onSelectPoint}
              onMoveEnd={(steps) => onChange(shiftDayEnd(route, dayId, steps))}
            />
          )}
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
