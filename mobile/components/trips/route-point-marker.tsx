import { ViewAnnotation, type ViewAnnotationProps } from "@maplibre/maplibre-react-native"
import { View } from "react-native"

import { POINT_TYPE } from "@shared/dtos/point"
import { getDayColor } from "@shared/itinerary/colors"

import type { LocatedRoutePoint } from "../../lib/itinerary/day-route"

// A route point's dot on the map. Colored by the day that owns it (M9l WP1), with the
// stop-or-waypoint distinction carried by size. Split-ring boundary markers (web's two-tone
// stop at a shared overnight point) are a flagged follow-up.
export function RoutePointMarker({
  id,
  point,
  ...annotationProps
}: {
  id: string
  point: LocatedRoutePoint
} & Pick<ViewAnnotationProps, "draggable" | "onPress" | "onDragStart" | "onDrag" | "onDragEnd">) {
  const color = getDayColor(point.dayNumber)
  const size = point.type === POINT_TYPE.STOP ? 14 : 8

  return (
    // Android draws the dot into an image as the marker appears, so a new look needs a new
    // marker. The marker's refresh() is no use here: React Native runs it before the view
    // updates of the same frame, redrawing the old dot.
    <ViewAnnotation
      key={`${color}-${size}`}
      id={id}
      lngLat={[point.longitude, point.latitude]}
      {...annotationProps}
    >
      {/* MapLibre sizes a marker's tap area to exactly its children's bounds, with no
          hit-slop of its own, and the dot is too small to tap: the target is this 32px box. */}
      <View style={{ width: 32, height: 32, alignItems: "center", justifyContent: "center" }}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: color,
            borderWidth: 2,
            borderColor: "white",
          }}
        />
      </View>
    </ViewAnnotation>
  )
}
