import { ChevronDownIcon, ChevronRightIcon, GripHorizontalIcon } from "lucide-react-native"
import { Pressable, View } from "react-native"
import { GestureDetector, usePanGesture } from "react-native-gesture-handler"

import { POINT_TYPE } from "@shared/dtos/point"
import { getDayColor } from "@shared/itinerary/colors"
import { palette } from "@shared/tokens"

import type { DaySection } from "../../lib/itinerary/route-draft"
import { Row } from "../ui/layout"
import { Text } from "../ui/text"

// The points list of the itinerary sheet (M46): a header for each day, which floats at the
// top while that day's points scroll under it, then the day's points. Headers and rows are
// this tall, so a height in the list says which point is there.
export const ROW_HEIGHT = 48

const rowsOf = (section: DaySection, collapsedDays: ReadonlySet<string>) =>
  collapsedDays.has(section.dayId) ? [] : section.points

// An open day with no points keeps one row, for the line saying so.
const bodyHeight = (section: DaySection, collapsedDays: ReadonlySet<string>) =>
  collapsedDays.has(section.dayId) ? 0 : Math.max(section.points.length, 1) * ROW_HEIGHT

/** How far down the list the header of `sections[index]` is when it isn't floating. */
export function headerTop(sections: DaySection[], collapsedDays: ReadonlySet<string>, index: number): number {
  return sections.slice(0, index).reduce((top, section) => top + ROW_HEIGHT + bodyHeight(section, collapsedDays), 0)
}

/** The point drawn at `height`, measured from the top of the first day's header. */
export function pointAt(sections: DaySection[], collapsedDays: ReadonlySet<string>, height: number): string | null {
  for (const [at, section] of sections.entries()) {
    const index = Math.floor((height - headerTop(sections, collapsedDays, at)) / ROW_HEIGHT) - 1
    const row = rowsOf(section, collapsedDays)[index]
    if (row) return row.point.id
  }
  return null
}

export type DayStartDrag = {
  /** `distance`: how far the handle has come from where it was taken, down being positive. */
  onMove: (distance: number) => void
  onDrop: (distance: number) => void
  onRelease: () => void
}

export function DayHeader({
  section,
  open,
  onToggle,
  drag,
}: {
  section: DaySection
  open: boolean
  onToggle: () => void
  /** Absent for the first day, which starts where the route does. */
  drag?: DayStartDrag
}) {
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon
  const count = section.points.length
  return (
    <Row className="items-center border-b border-border bg-card pl-4 pr-2" style={{ height: ROW_HEIGHT }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${open ? "Collapse" : "Expand"} day ${section.dayNumber}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        className="h-full min-w-0 flex-1 flex-row items-center gap-2"
      >
        <Chevron size={18} color={palette.ocean700} />
        <View className="h-3 w-3 rounded-full" style={{ backgroundColor: getDayColor(section.dayNumber) }} />
        <Text className="text-sm font-semibold">{`Day ${section.dayNumber}`}</Text>
        <Text className="text-xs text-muted-foreground">{count === 1 ? "1 point" : `${count} points`}</Text>
      </Pressable>
      {drag && <DayStartHandle dayNumber={section.dayNumber} drag={drag} />}
    </Row>
  )
}

export function DayPointRows({
  section,
  markedPointId,
  markedDayNumber,
  onSelectPoint,
}: {
  section: DaySection
  /** The point a dragged handle is over, which its day would start on. */
  markedPointId: string | null
  markedDayNumber: number | null
  onSelectPoint: (pointId: string) => void
}) {
  return (
    <View>
      {section.points.length === 0 && (
        <View className="justify-center px-4" style={{ height: ROW_HEIGHT }}>
          <Text className="text-xs text-muted-foreground" numberOfLines={2}>
            No points yet. Drag this day&apos;s handle onto an earlier point, or tap the map.
          </Text>
        </View>
      )}
      {section.points.map(({ point, number }) => (
        <Pressable
          key={point.id}
          accessibilityRole="button"
          onPress={() => onSelectPoint(point.id)}
          className="flex-row items-center gap-2 px-4"
          style={{ height: ROW_HEIGHT }}
        >
          <Text className="w-6 text-right text-xs tabular-nums text-muted-foreground">{number}</Text>
          <Text className="min-w-0 flex-1 text-sm" numberOfLines={1}>
            {point.name || (point.type === POINT_TYPE.STOP ? "Stop" : "Waypoint")}
          </Text>
          {point.id === markedPointId && markedDayNumber != null && (
            <View
              pointerEvents="none"
              className="absolute left-0 right-0 top-0 items-end border-t-2"
              style={{ borderColor: getDayColor(markedDayNumber) }}
            >
              <Text className="bg-card px-2 text-xs font-semibold">{`Day ${markedDayNumber} starts here`}</Text>
            </View>
          )}
        </Pressable>
      ))}
    </View>
  )
}

function DayStartHandle({ dayNumber, drag }: { dayNumber: number; drag: DayStartDrag }) {
  const pan = usePanGesture({
    testID: `day-start-drag-${dayNumber}`,
    runOnJS: true,
    disableReanimated: true,
    // Takes the touch at once, ahead of the sheet's own scrolling and dragging.
    minDistance: 0,
    onUpdate: (event) => drag.onMove(event.translationY),
    onDeactivate: (event) => {
      if (!event.canceled) drag.onDrop(event.translationY)
    },
    onFinalize: drag.onRelease,
  })

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityLabel={`Move where day ${dayNumber} starts`}
        accessibilityHint="Drag onto the point the day should start on"
        collapsable={false}
        className="h-full w-14 items-center justify-center"
      >
        <GripHorizontalIcon size={22} color={palette.ocean700} />
      </View>
    </GestureDetector>
  )
}
