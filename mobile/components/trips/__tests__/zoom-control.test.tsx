import { fireEvent, render } from "@testing-library/react-native"
import type { CameraRef } from "@maplibre/maplibre-react-native"
import type { RefObject } from "react"

import { ZoomControl } from "../zoom-control"

function cameraWith(zoomTo: jest.Mock): RefObject<CameraRef | null> {
  return { current: { zoomTo } as unknown as CameraRef }
}

describe("ZoomControl", () => {
  it("zooms in and out by one step from the current zoom", async () => {
    const zoomTo = jest.fn()
    const { getByText } = await render(<ZoomControl cameraRef={cameraWith(zoomTo)} zoom={10} bottomInset={16} />)

    await fireEvent.press(getByText("+"))
    await fireEvent.press(getByText("−"))

    expect(zoomTo).toHaveBeenNthCalledWith(1, 11, { duration: 200 })
    expect(zoomTo).toHaveBeenNthCalledWith(2, 9, { duration: 200 })
  })

  // The itinerary sheet docks over the map's bottom edge, so the control is lifted clear of
  // it by the amount the screen works out from the sheet's collapsed height.
  it("sits the given distance above the bottom of the map", async () => {
    const { getByTestId } = await render(
      <ZoomControl cameraRef={cameraWith(jest.fn())} zoom={10} bottomInset={120} />,
    )

    expect(getByTestId("zoom-control")).toHaveStyle({ bottom: 120 })
  })
})
