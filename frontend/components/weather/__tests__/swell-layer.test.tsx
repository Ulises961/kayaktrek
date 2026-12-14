import { render } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { SWELL_COLOR, SWELL_MAX_OPACITY, SWELL_STROKE_WIDTH } from "@/lib/weather/swell-dashes"
import { controlFrames, eastwardGrid, fakeMap, recordCanvas } from "./map-canvas-harness"

let map = fakeMap()
vi.mock("react-leaflet", () => ({ useMap: () => map }))

import { SwellLayer } from "../swell-layer"

const GRID = eastwardGrid(1.5)

let canvas: ReturnType<typeof recordCanvas>
let nextFrame: ReturnType<typeof controlFrames>

beforeEach(() => {
  map = fakeMap()
  canvas = recordCanvas()
  nextFrame = controlFrames()
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe("SwellLayer", () => {
  it("draws white crest dashes, each as faint as its moment in the cycle", () => {
    render(<SwellLayer data={GRID} />)
    nextFrame()
    nextFrame(300)

    expect(canvas.strokes.length).toBeGreaterThan(0)
    for (const stroke of canvas.strokes) {
      expect(stroke.style).toBe(SWELL_COLOR)
      expect(stroke.width).toBe(SWELL_STROKE_WIDTH)
      expect(stroke.alpha).toBeGreaterThan(0)
      expect(stroke.alpha).toBeLessThanOrEqual(SWELL_MAX_OPACITY)
    }
    expect(new Set(canvas.strokes.map((stroke) => stroke.alpha)).size).toBeGreaterThan(1)
  })

  it("takes the dashes away while the map zooms", () => {
    render(<SwellLayer data={GRID} />)
    nextFrame()
    nextFrame()

    map.fire("zoomstart")
    canvas.forget()
    nextFrame(1000)

    expect(canvas.strokes).toHaveLength(0)
  })

  it("leaves no canvas behind", () => {
    const { unmount } = render(<SwellLayer data={GRID} />)
    unmount()

    expect(map.overlayPane.querySelector("canvas")).toBeNull()
    expect(map.listenerCount()).toBe(0)
  })
})
