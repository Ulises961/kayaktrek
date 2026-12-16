import { render } from "@testing-library/react-native"

import { POINT_TYPE } from "@shared/dtos/point"

import type { LocatedRoutePoint } from "../../../lib/itinerary/day-route"
import { RoutePointMarker } from "../route-point-marker"

const mockRefresh = jest.fn()

// The native marker, reduced to the one method this component drives.
jest.mock("@maplibre/maplibre-react-native", () => {
  const React = jest.requireActual("react")
  return {
    ViewAnnotation: ({ ref, children }: { ref: React.Ref<unknown>; children: React.ReactNode }) => {
      React.useImperativeHandle(ref, () => ({ refresh: mockRefresh }))
      return children
    },
  }
})

const POINT: LocatedRoutePoint = {
  id: "cape",
  latitude: 42,
  longitude: 3,
  dayNumber: 1,
  type: POINT_TYPE.POSITION,
}

const marker = (changes: Partial<LocatedRoutePoint> = {}) => (
  <RoutePointMarker id="cape" point={{ ...POINT, ...changes }} />
)

// Android draws a marker into an image once, so a dot that changed has to be drawn again.
describe("RoutePointMarker", () => {
  async function shown() {
    const view = await render(marker())
    mockRefresh.mockClear()
    return view
  }

  it("is drawn again when the point moves to another day", async () => {
    const { rerender } = await shown()

    await rerender(marker({ dayNumber: 2 }))

    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it("is drawn again when the point becomes a stop", async () => {
    const { rerender } = await shown()

    await rerender(marker({ type: POINT_TYPE.STOP }))

    expect(mockRefresh).toHaveBeenCalledTimes(1)
  })

  it("is left alone while it only moves", async () => {
    const { rerender } = await shown()

    await rerender(marker({ latitude: 43 }))

    expect(mockRefresh).not.toHaveBeenCalled()
  })
})
