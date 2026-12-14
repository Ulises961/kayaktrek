import { render } from "@testing-library/react"
import React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { VIEW_SETTLE_MS } from "@/lib/map/view-change"
import {
  COMET_HEAD_WIDTH,
  COMET_TAIL_STEPS,
  particleCountFor,
  particleCountForForecast,
} from "@/lib/weather/velocity-frame"
import { windSpeedColor } from "@/lib/weather/wind-scale"
import { controlFrames, eastwardGrid, fakeMap, MAP_SIZE, recordCanvas } from "./map-canvas-harness"

let map = fakeMap()
vi.mock("react-leaflet", () => ({ useMap: () => map }))

import { WindLayer } from "../wind-layer"

const SPEED = 4
const GRID = eastwardGrid(SPEED)
const SIZE = { width: MAP_SIZE.x, height: MAP_SIZE.y }
const MULTIPLIER = 0.0016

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

// The first frame seeds the particles; the second moves them, and so draws.
function draw() {
  nextFrame()
  canvas.forget()
  nextFrame()
}

const heads = () => canvas.fills.reduce((total, fill) => total + fill.points, 0)

describe("WindLayer", () => {
  it("lays a canvas over the map that lets the pointer through", () => {
    render(<WindLayer data={GRID} />)

    const element = map.overlayPane.querySelector("canvas")
    expect(element?.style.pointerEvents).toBe("none")
    expect(element).toHaveClass("leaflet-zoom-hide")
  })

  it("draws each particle as a head and a tail that thins and fades behind it", () => {
    render(<WindLayer data={GRID} particleMultiplier={MULTIPLIER} />)
    draw()

    const asked = particleCountFor(SIZE, MULTIPLIER)
    expect(heads()).toBeGreaterThan(asked * 0.8)
    expect(heads()).toBeLessThanOrEqual(asked)
    expect(canvas.strokes.map((stroke) => stroke.width)).toEqual(
      COMET_TAIL_STEPS.map((step) => step.width * COMET_HEAD_WIDTH),
    )
    expect(canvas.strokes.map((stroke) => stroke.alpha)).toEqual(
      COMET_TAIL_STEPS.map((step) => step.opacity),
    )
    // One line of tail per head in every step.
    for (const stroke of canvas.strokes) expect(stroke.points).toBe(heads())
    expect(canvas.fills.map((fill) => fill.alpha)).toEqual([1])
  })

  it("colours the comets by the speed of the wind under them", () => {
    render(<WindLayer data={GRID} />)
    draw()

    const color = windSpeedColor(SPEED)
    expect(new Set([...canvas.fills, ...canvas.strokes].map((paint) => paint.style))).toEqual(
      new Set([color]),
    )
  })

  it("can be painted in a scale of its own", () => {
    render(<WindLayer data={GRID} colors={["#123456"]} />)
    draw()

    expect(canvas.fills.map((fill) => fill.style)).toEqual(["#123456"])
  })

  it("thins to the part of the screen the forecast disc covers", () => {
    const disc = { center: [54.1, -4.5] as [number, number], radiusKm: 4 }
    render(<WindLayer data={GRID} particleMultiplier={MULTIPLIER} disc={disc} />)
    draw()

    // The shared density rule counts zoom on 512 px tiles, one level under Leaflet's.
    const view = {
      center: [-4.5, 54.1] as [number, number],
      zoom: map.getZoom() - 1,
      bearing: 0,
      pitch: 0,
    }
    const asked = particleCountForForecast(view, SIZE, disc, MULTIPLIER)
    expect(asked).toBeLessThan(particleCountFor(SIZE, MULTIPLIER))
    expect(heads()).toBeGreaterThan(0)
    expect(heads()).toBeLessThanOrEqual(asked)
  })

  it("takes the comets away while the map moves and brings them back once it has settled", () => {
    render(<WindLayer data={GRID} />)
    draw()

    map.fire("movestart")
    expect(canvas.context.clearRect).toHaveBeenCalled()
    canvas.forget()
    nextFrame(VIEW_SETTLE_MS * 3)
    expect(canvas.fills).toHaveLength(0)

    map.fire("moveend")
    nextFrame()
    nextFrame(VIEW_SETTLE_MS / 2)
    expect(canvas.fills).toHaveLength(0)

    nextFrame(VIEW_SETTLE_MS)
    nextFrame()
    expect(canvas.fills.length).toBeGreaterThan(0)
  })

  it("fades in rather than popping on", () => {
    render(<WindLayer data={GRID} />)
    const element = map.overlayPane.querySelector("canvas")!
    draw()
    const early = Number(element.style.opacity)
    for (let frame = 0; frame < 40; frame++) nextFrame()

    expect(early).toBeGreaterThan(0)
    expect(Number(element.style.opacity)).toBeGreaterThan(early)
  })

  it("adds no canvas for a grid with nothing in it", () => {
    render(<WindLayer data={[]} />)

    expect(map.overlayPane.querySelector("canvas")).toBeNull()
  })

  it("leaves nothing behind when it goes: no canvas, no listeners, no frames", () => {
    const { unmount } = render(<WindLayer data={GRID} />)
    draw()

    unmount()
    canvas.forget()
    nextFrame()

    expect(map.overlayPane.querySelector("canvas")).toBeNull()
    expect(map.listenerCount()).toBe(0)
    expect(canvas.fills).toHaveLength(0)
  })
})
