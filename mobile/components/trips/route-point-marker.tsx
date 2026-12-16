import { ViewAnnotation, type ViewAnnotationProps, type ViewAnnotationRef } from "@maplibre/maplibre-react-native"
import { useEffect, useRef } from "react"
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
  const annotation = useRef<ViewAnnotationRef>(null)
  const color = getDayColor(point.dayNumber)
  const size = point.type === POINT_TYPE.STOP ? 14 : 8

  // Android draws the dot into an image once, and again only when asked.
  useEffect(() => {
    annotation.current?.refresh()
  }, [color, size])

  return (
    <ViewAnnotation ref={annotation} id={id} lngLat={[point.longitude, point.latitude]} {...annotationProps}>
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
