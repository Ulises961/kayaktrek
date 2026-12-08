import { useState } from "react"

// Which forecast layers the itinerary map draws. Both start on: the moving wind and swell are
// part of the information the map gives, so turning them off is the paddler's own choice, never
// the default. They are independent, as on web, so either or both can be on.
//
// `seedMapView` is how the map is asked for its current view. The map only reports a view when
// it moves, so a layer switched on at rest has nothing to draw against until it is asked once.
// A layer that starts on is seeded by the screen when the map has loaded.
export function useOverlayLayers(seedMapView: () => void): {
  windOn: boolean
  swellOn: boolean
  toggleWind: () => void
  toggleSwell: () => void
} {
  const [windOn, setWindOn] = useState(true)
  const [swellOn, setSwellOn] = useState(true)

  function toggleWind() {
    if (!windOn) seedMapView()
    setWindOn(!windOn)
  }

  function toggleSwell() {
    if (!swellOn) seedMapView()
    setSwellOn(!swellOn)
  }

  return { windOn, swellOn, toggleWind, toggleSwell }
}
