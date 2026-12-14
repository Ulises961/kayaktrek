// What the wind and swell layers need from a browser and from Leaflet, for jsdom: a map that
// reports a view and fires events, a canvas context that records what is drawn, and frames the
// test steps through itself.
import { act } from "@testing-library/react"
import L from "leaflet"
import { vi } from "vitest"
import type { VelocityGridLayer } from "@/lib/types/ui"

export const MAP_SIZE = { x: 800, y: 600 }

export function fakeMap() {
  const overlayPane = document.createElement("div")
  const handlers = new Map<string, Set<() => void>>()
  return {
    overlayPane,
    getPanes: () => ({ overlayPane }),
    getSize: () => L.point(MAP_SIZE.x, MAP_SIZE.y),
    getCenter: () => ({ lat: 54.1, lng: -4.5 }),
    getZoom: () => 11,
    containerPointToLayerPoint: () => L.point(0, 0),
    on(types: string, handler: () => void) {
      for (const type of types.split(" ")) {
        handlers.set(type, (handlers.get(type) ?? new Set()).add(handler))
      }
    },
    off(types: string, handler: () => void) {
      for (const type of types.split(" ")) handlers.get(type)?.delete(handler)
    },
    fire(type: string) {
      act(() => handlers.get(type)?.forEach((handler) => handler()))
    },
    listenerCount: () => [...handlers.values()].reduce((total, set) => total + set.size, 0),
  }
}

type Paint = { style: string; width: number; alpha: number; points: number }

// Records each fill and stroke with the paint it was made with.
export function recordCanvas() {
  const fills: Paint[] = []
  const strokes: Paint[] = []
  let points = 0
  const context = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    globalAlpha: 1,
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(() => {
      points = 0
    }),
    moveTo: vi.fn(),
    lineTo: vi.fn(() => points++),
    arc: vi.fn(() => points++),
    fill: vi.fn(() =>
      fills.push({ style: context.fillStyle, width: 0, alpha: context.globalAlpha, points }),
    ),
    stroke: vi.fn(() =>
      strokes.push({
        style: context.strokeStyle,
        width: context.lineWidth,
        alpha: context.globalAlpha,
        points,
      }),
    ),
  }
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
    context as unknown as CanvasRenderingContext2D,
  )
  return {
    context,
    fills,
    strokes,
    forget() {
      fills.length = 0
      strokes.length = 0
    },
  }
}

/** Frames happen only when the returned function is called, `elapsed` ms apart. */
export function controlFrames() {
  const pending = new Map<number, FrameRequestCallback>()
  let nextId = 0
  let now = 1000
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    pending.set(++nextId, callback)
    return nextId
  })
  vi.stubGlobal("cancelAnimationFrame", (id: number) => pending.delete(id))
  return function nextFrame(elapsed = 16) {
    now += elapsed
    const callbacks = [...pending.values()]
    pending.clear()
    act(() => callbacks.forEach((callback) => callback(now)))
  }
}

/** A field over the whole view blowing east at `speed` m/s, in the backend's grid format. */
export function eastwardGrid(speed: number): VelocityGridLayer[] {
  const header = {
    parameterUnit: "m.s-1",
    parameterCategory: 2,
    parameterNumberName: "component",
    la1: 54.5,
    la2: 53.7,
    lo1: -5,
    lo2: -4,
    nx: 2,
    ny: 2,
    dx: 1,
    dy: 0.8,
  }
  return [
    { header: { ...header, parameterNumber: 2 }, data: [speed, speed, speed, speed] },
    { header: { ...header, parameterNumber: 3 }, data: [0, 0, 0, 0] },
  ]
}
