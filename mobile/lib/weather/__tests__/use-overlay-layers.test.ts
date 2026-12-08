import { act, renderHook } from "@testing-library/react-native"

import { useOverlayLayers } from "../use-overlay-layers"

describe("useOverlayLayers", () => {
  it("starts with wind and swell both on: the animation is part of the forecast, not an extra", async () => {
    const { result } = await renderHook(() => useOverlayLayers(jest.fn()))

    expect(result.current.windOn).toBe(true)
    expect(result.current.swellOn).toBe(true)
  })

  it("switches a layer off and on again, leaving the other layer alone", async () => {
    const { result } = await renderHook(() => useOverlayLayers(jest.fn()))

    await act(async () => result.current.toggleWind())
    expect(result.current.windOn).toBe(false)
    expect(result.current.swellOn).toBe(true)

    await act(async () => result.current.toggleWind())
    expect(result.current.windOn).toBe(true)
  })

  it("asks for the map's view only when a layer is switched on, since a layer already on has one", async () => {
    const seedMapView = jest.fn()
    const { result } = await renderHook(() => useOverlayLayers(seedMapView))

    await act(async () => result.current.toggleSwell())
    expect(result.current.swellOn).toBe(false)
    expect(seedMapView).not.toHaveBeenCalled()

    await act(async () => result.current.toggleSwell())
    expect(result.current.swellOn).toBe(true)
    expect(seedMapView).toHaveBeenCalledTimes(1)
  })
})
