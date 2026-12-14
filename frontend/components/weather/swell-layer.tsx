"use client"
// Swell as wave crests: one short dash per data point, fading in place while the next appears a
// step further along the flow. The geometry and timing are the mobile overlay's own
// (lib/weather/swell-dashes.ts).

import { useCallback, useMemo } from "react"
import { useMapCanvas, type MapScene } from "@/hooks/use-map-canvas"
import type { VelocityGridLayer } from "@/lib/types/ui"
import {
  SWELL_COLOR,
  SWELL_FADE_IN_MS,
  SWELL_MAX_OPACITY,
  SWELL_MIN_ALPHA,
  SWELL_STROKE_WIDTH,
  swellDashes,
  swellLattice,
} from "@/lib/weather/swell-dashes"
import { velocityFieldFromGrid } from "@/lib/weather/velocity-field"

export function SwellLayer({ data }: { data: VelocityGridLayer[] }) {
  const field = useMemo(() => velocityFieldFromGrid(data), [data])

  const scene = useCallback<MapScene>(
    (view, size) => {
      const nodes = swellLattice(field!, view, size)

      return (context, { timeSeconds }) => {
        context.strokeStyle = SWELL_COLOR
        context.lineWidth = SWELL_STROKE_WIDTH
        context.lineCap = "butt"
        for (const dash of swellDashes(nodes, view, size, timeSeconds)) {
          if (dash.alpha < SWELL_MIN_ALPHA) continue
          context.globalAlpha = dash.alpha * SWELL_MAX_OPACITY
          context.beginPath()
          context.moveTo(dash.from.x, dash.from.y)
          context.lineTo(dash.to.x, dash.to.y)
          context.stroke()
        }
      }
    },
    [field],
  )

  // The canvas itself only carries the fade in: each dash has its own strength.
  useMapCanvas(field ? scene : null, 1, SWELL_FADE_IN_MS)
  return null
}
