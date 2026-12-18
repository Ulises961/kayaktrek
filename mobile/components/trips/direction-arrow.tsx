import Svg, { G, Polygon } from "react-native-svg"

// The wind or wave direction of an hour card: an arrow pointing `degrees` clockwise from north.
// It is turned inside its drawing, about its centre, on a canvas wider than the arrow. Turning
// the view instead (a `transform` style) made Android clip it to its own rectangle, which cut
// an arrow pointing sideways to a sliver.
export function DirectionArrow({
  degrees,
  size,
  color,
  testID,
}: {
  degrees: number
  size: number
  color: string
  testID?: string
}) {
  return (
    <Svg width={size} height={size} viewBox="-2 -2 28 28" testID={testID}>
      <G transform={`rotate(${degrees} 12 12)`}>
        <Polygon
          points="12 2 19 21 12 17 5 21 12 2"
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinejoin="round"
        />
      </G>
    </Svg>
  )
}
