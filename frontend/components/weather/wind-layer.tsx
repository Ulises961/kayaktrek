"use client"
// The animated wind: comets drifting with the flow, a round head with a tail that thins and
// fades behind it. The particles, their movement and the comet shapes are the mobile overlay's
// own (lib/weather/velocity-frame.ts), so the two clients draw the same wind.

import { useCallback, useMemo } from "react"
import { useMapCanvas, type MapScene } from "@/hooks/use-map-canvas"
import type { VelocityGridLayer } from "@/lib/types/ui"
import { velocityFieldFromGrid } from "@/lib/weather/velocity-field"
import {
  advanceFrame,
  COMET_HEAD_WIDTH,
  COMET_MIN_TAIL_PX,
  COMET_TAIL_SECONDS,
  COMET_TAIL_STEPS,
  cometShapes,
  particleCountFor,
  particleCountForForecast,
  seedParticles,
  WIND_FADE_IN_MS,
  WIND_OPACITY,
  WIND_PIXELS_PER_SECOND_PER_METRE_SECOND,
  type Segment,
} from "@/lib/weather/velocity-frame"
import { WIND_SPEED_COLORS, windSpeedColor } from "@/lib/weather/wind-scale"

export type WindLayerProps = {
  data: VelocityGridLayer[]
  /** Calm to strong, over the same speed window as the legend. */
  colors?: readonly string[]
  headWidth?: number
  /** Particles per screen pixel. */
  particleMultiplier?: number
  pixelsPerSecondPerMetreSecond?: number
  /** The forecast area, [latitude, longitude] and a radius: density follows how much of the screen it covers. */
  disc?: { center: [number, number]; radiusKm: number }
}

export function WindLayer({
  data,
  colors = WIND_SPEED_COLORS,
  headWidth = COMET_HEAD_WIDTH,
  particleMultiplier = 0.0016,
  pixelsPerSecondPerMetreSecond = WIND_PIXELS_PER_SECOND_PER_METRE_SECOND,
  disc,
}: WindLayerProps) {
  const field = useMemo(() => velocityFieldFromGrid(data), [data])

  const scene = useCallback<MapScene>(
    (view, size) => {
      const count = disc
        ? particleCountForForecast(view, size, disc, particleMultiplier)
        : particleCountFor(size, particleMultiplier)
      const particles = seedParticles(field!, view, size, count)

      return (context, { dtSeconds }) => {
        const segments = advanceFrame(particles, field!, view, size, dtSeconds, {
          pixelsPerSecondPerMetreSecond,
          trailSeconds: COMET_TAIL_SECONDS,
          minTrailPixels: COMET_MIN_TAIL_PX,
        })
        // Comets of one colour are drawn together, a path per tail step and one for the heads.
        const byColor = new Map<string, Segment[]>()
        for (const segment of segments) {
          const color = windSpeedColor(segment[2], colors)
          const group = byColor.get(color)
          if (group) group.push(segment)
          else byColor.set(color, [segment])
        }
        for (const [color, group] of byColor)
          drawComets(context, cometShapes(group), color, headWidth)
      }
    },
    [field, disc, particleMultiplier, pixelsPerSecondPerMetreSecond, colors, headWidth],
  )

  useMapCanvas(field ? scene : null, WIND_OPACITY, WIND_FADE_IN_MS)
  return null
}

function drawComets(
  context: CanvasRenderingContext2D,
  { tails, heads }: ReturnType<typeof cometShapes>,
  color: string,
  headWidth: number,
) {
  context.strokeStyle = color
  context.lineCap = "butt"
  tails.forEach((points, step) => {
    context.lineWidth = COMET_TAIL_STEPS[step].width * headWidth
    context.globalAlpha = COMET_TAIL_STEPS[step].opacity
    context.beginPath()
    for (let i = 0; i < points.length; i += 2) {
      context.moveTo(points[i].x, points[i].y)
      context.lineTo(points[i + 1].x, points[i + 1].y)
    }
    context.stroke()
  })

  context.globalAlpha = 1
  context.fillStyle = color
  context.beginPath()
  for (const { x, y } of heads) {
    context.moveTo(x + headWidth / 2, y)
    context.arc(x, y, headWidth / 2, 0, 2 * Math.PI)
  }
  context.fill()
}
