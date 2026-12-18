import { BottomSheetScrollView, type BottomSheetScrollViewMethods } from "@gorhom/bottom-sheet"
import { CalendarIcon } from "lucide-react-native"
import { type ReactNode, useRef, useState } from "react"
import { Pressable, View } from "react-native"

import type { Day } from "@shared/dtos/day"
import { getDayColor } from "@shared/itinerary/colors"
import { palette } from "@shared/tokens"
import { formatDayDate } from "@shared/utils/date"

import { daySections } from "../../lib/itinerary/route-draft"
import { type EditableRoute, startDayAt } from "../../lib/itinerary/route-edits"
import { Button } from "../ui/button"
import { Row, Stack } from "../ui/layout"
import { SectionLabel } from "../ui/section-label"
import { Text } from "../ui/text"
import { DayHeader, DayPointRows, type DayStartDrag, headerTop, pointAt, ROW_HEIGHT } from "./day-sections"

// The itinerary sheet in edit mode (M46): what can be done to the day chosen in the day rail,
// and to the whole trip. While the trip is being planned it also lists every day's points,
// each day under a header that floats while its points scroll by and whose handle moves where
// the day starts. That is held as a draft until saved.
export function RouteEditPanel({
  route,
  day,
  showStops,
  collapsedDays,
  onToggleDay,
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
  /** The days whose points are closed, kept by the screen so they stay closed. */
  collapsedDays: ReadonlySet<string>
  onToggleDay: (dayId: string) => void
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
  const sections = showStops ? daySections(route) : []
  const scroll = useRef<BottomSheetScrollViewMethods>(null)
  const scrolled = useRef(0)
  const aboveList = useRef(0)
  // Where a dragged handle would put its day's start.
  const [mark, setMark] = useState<{ pointId: string; dayNumber: number } | null>(null)

  /** The point a handle dragged `distance` down is over, if its day can start there. */
  function startUnder(index: number, distance: number): string | null {
    // Heights in the list are measured from the first day's header.
    const floatingAt = scrolled.current - aboveList.current
    const handleAt = Math.max(headerTop(sections, collapsedDays, index), floatingAt) + ROW_HEIGHT / 2
    const finger = handleAt + distance
    if (finger - floatingAt < ROW_HEIGHT) return null
    const pointId = pointAt(sections, collapsedDays, finger)
    return pointId && startDayAt(route, sections[index].dayId, pointId) !== route ? pointId : null
  }

  function dragOf(index: number): DayStartDrag {
    const { dayId, dayNumber } = sections[index]
    return {
      onMove: (distance) => {
        const pointId = startUnder(index, distance)
        setMark(pointId ? { pointId, dayNumber } : null)
      },
      onDrop: (distance) => {
        const pointId = startUnder(index, distance)
        if (pointId) onChange(startDayAt(route, dayId, pointId))
      },
      onRelease: () => setMark(null),
    }
  }

  function toggle(index: number) {
    const { dayId } = sections[index]
    const top = aboveList.current + headerTop(sections, collapsedDays, index)
    // Closing a floating header would otherwise leave the list in the middle of a later day.
    if (!collapsedDays.has(dayId) && scrolled.current > top) scroll.current?.scrollTo({ y: top, animated: false })
    onToggleDay(dayId)
  }

  return (
    <View className="flex-1">
      <BottomSheetScrollView
        ref={scroll}
        testID="edit-scroll"
        // The first child is everything above the days; then a header and a body for each.
        stickyHeaderIndices={sections.map((_section, index) => 1 + index * 2)}
        onScroll={(event) => {
          scrolled.current = event.nativeEvent.contentOffset.y
        }}
      >
        <View
          testID="edit-top"
          collapsable={false}
          onLayout={(event) => {
            aboveList.current = event.nativeEvent.layout.height
          }}
        >
          <Stack className="gap-3 px-4 pb-3 pt-3">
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

            {dayActions}

            {sections.length > 0 && <SectionLabel>Points</SectionLabel>}
          </Stack>
        </View>

        {sections.flatMap((section, index) => {
          const open = !collapsedDays.has(section.dayId)
          return [
            <DayHeader
              key={`${section.dayId}-header`}
              section={section}
              open={open}
              onToggle={() => toggle(index)}
              drag={index > 0 ? dragOf(index) : undefined}
            />,
            <View key={`${section.dayId}-points`}>
              {open && (
                <DayPointRows
                  section={section}
                  markedPointId={mark?.pointId ?? null}
                  markedDayNumber={mark?.dayNumber ?? null}
                  onSelectPoint={onSelectPoint}
                />
              )}
            </View>,
          ]
        })}

        <View className="px-4 pb-8 pt-3">{tripActions}</View>
      </BottomSheetScrollView>
      {dirty && (
        // Outside the list: however far it is scrolled, or however many days are closed, an
        // unsaved rearrangement keeps its Save in reach.
        <Stack className="gap-2 border-t border-primary/30 bg-card px-4 pb-6 pt-3">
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
    </View>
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
