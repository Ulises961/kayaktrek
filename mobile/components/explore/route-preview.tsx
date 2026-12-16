import { useState } from "react"
import { Image, View } from "react-native"
import Svg, { Polyline } from "react-native-svg"

import { palette } from "@shared/tokens"

import { Text } from "@mobile/components/ui/text"
import { mapThumbnail, TILE_SIZE } from "@mobile/lib/map/thumbnail"

// The route over a still map, from the simplified [lat, lng] pairs the explore listing
// already carries. A MapLibre instance per card in a scrolling list is a real performance
// problem (the M9b2 plan WP3), so this is a handful of the proxy's tiles, which the phone
// caches, with the line drawn over them.
const HEIGHT = 112

export function RoutePreview({ positions }: { positions: [number, number][] }) {
  // The tiles depend on how wide the card turns out to be.
  const [width, setWidth] = useState(0)

  // Two points are the minimum that can draw a line. One (or none) would render an
  // empty box, which reads as a failed image rather than a route with no geometry.
  if (positions.length < 2) return null

  const map = width > 0 ? mapThumbnail(positions, width, HEIGHT) : null
  const line = map?.points.map(([x, y]) => `${x},${y}`).join(" ")

  return (
    <View
      testID="route-preview"
      className="overflow-hidden rounded-md bg-muted"
      style={{ height: HEIGHT }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {map && (
        <>
          {map.tiles.map((tile) => (
            <Image
              key={tile.url}
              testID="map-tile"
              source={{ uri: tile.url }}
              fadeDuration={0}
              style={{ position: "absolute", left: tile.left, top: tile.top, width: TILE_SIZE, height: TILE_SIZE }}
            />
          ))}
          <Svg width={width} height={HEIGHT}>
            {/* A white casing keeps the line readable over water and land alike. */}
            <Polyline points={line} fill="none" stroke="white" strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" />
            <Polyline points={line} fill="none" stroke={palette.ocean700} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
          </Svg>
          <Text className="absolute bottom-0 right-0 bg-card px-1 text-[9px] text-muted-foreground">
            © OpenStreetMap
          </Text>
        </>
      )}
    </View>
  )
}
