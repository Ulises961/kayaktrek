import { GripHorizontalIcon } from "lucide-react-native"
import { useState } from "react"
import { Pressable, View } from "react-native"
import { GestureDetector, usePanGesture } from "react-native-gesture-handler"

import { POINT_TYPE } from "@shared/dtos/point"
import { palette } from "@shared/tokens"

import { cn } from "../../lib/cn"
import type { DayStop } from "../../lib/itinerary/route-draft"
import { Row } from "../ui/layout"
import { Text } from "../ui/text"

// Every row is this tall, so the distance dragged says how many points the end has crossed.
const ROW_HEIGHT = 48

// The points of one day, with the next day's below them (M46). The line saying where the day
// ends is dragged along the list to move it. Rows are placed absolutely: the dragged line stays
// the same view under the finger while the points move around it.
export function DayPoints({
  stops,
  dayNumber,
  onSelectPoint,
  onMoveEnd,
}: {
  stops: DayStop[]
  dayNumber: number
  onSelectPoint: (pointId: string) => void
  /** How many points later the day now ends; negative for earlier. */
  onMoveEnd: (steps: number) => void
}) {
  const [dragged, setDragged] = useState(0)
  const end = stops.findIndex((stop) => stop.kind === "end")
  // A day keeps at least one leg, and takes no more than the next day has.
  const stepsFor = (distance: number) =>
    Math.max(Math.min(0, 1 - end), Math.min(stops.length - 1 - end, Math.round(distance / ROW_HEIGHT)))
  const endsAt = end + stepsFor(dragged)
  const hasEnd = end >= 0

  return (
    <View style={{ height: (stops.length + (hasEnd ? 1 : 0)) * ROW_HEIGHT }}>
      {stops.map((stop, index) => (
        <Slot key={stop.point.id} at={hasEnd && index > endsAt ? index + 1 : index}>
          <StopRow stop={stop} later={hasEnd && index > endsAt} onPress={() => onSelectPoint(stop.point.id)} />
        </Slot>
      ))}
      {hasEnd && (
        <Slot key="day-end" at={endsAt + 1}>
          <DayEndHandle
            dayNumber={dayNumber}
            onDrag={setDragged}
            onDrop={(distance) => {
              const steps = stepsFor(distance)
              if (steps !== 0) onMoveEnd(steps)
            }}
          />
        </Slot>
      )}
    </View>
  )
}

function Slot({ at, children }: { at: number; children: React.ReactNode }) {
  return (
    <View style={{ position: "absolute", left: 0, right: 0, top: at * ROW_HEIGHT, height: ROW_HEIGHT }}>
      {children}
    </View>
  )
}

function StopRow({ stop, later, onPress }: { stop: DayStop; later: boolean; onPress: () => void }) {
  const name = stop.point.name || (stop.point.type === POINT_TYPE.STOP ? "Stop" : "Waypoint")
  return (
    <Row className={cn("h-full items-center gap-2", later && "opacity-50")}>
      <Text className="w-6 text-right text-xs tabular-nums text-muted-foreground">{stop.number}</Text>
      <Pressable accessibilityRole="button" onPress={onPress} className="h-full min-w-0 flex-1 justify-center">
        <Text className="text-sm" numberOfLines={1}>
          {name}
        </Text>
        {stop.kind === "start" && <Text className="text-xs text-muted-foreground">Sets off from here</Text>}
      </Pressable>
    </Row>
  )
}

function DayEndHandle({
  dayNumber,
  onDrag,
  onDrop,
}: {
  dayNumber: number
  onDrag: (distance: number) => void
  onDrop: (distance: number) => void
}) {
  const pan = usePanGesture({
    testID: "day-end-drag",
    runOnJS: true,
    disableReanimated: true,
    // Takes the touch at once, ahead of the sheet's own scrolling and dragging.
    minDistance: 0,
    onUpdate: (event) => onDrag(event.translationY),
    onDeactivate: (event) => {
      if (!event.canceled) onDrop(event.translationY)
    },
    onFinalize: () => onDrag(0),
  })

  return (
    <GestureDetector gesture={pan}>
      <Row
        accessible
        accessibilityHint="Drag up or down to move where the day ends"
        className="h-full items-center gap-2 rounded-md border border-primary/40 bg-primary/10 px-3"
      >
        <GripHorizontalIcon size={18} color={palette.ocean700} />
        <Text className="text-sm font-medium text-primary">{`Day ${dayNumber} ends here`}</Text>
      </Row>
    </GestureDetector>
  )
}
