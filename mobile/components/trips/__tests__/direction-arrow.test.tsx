import { render, screen } from "@testing-library/react-native"

import { arrowAngle } from "../../../test-utils/arrow-angle"
import { DirectionArrow } from "../direction-arrow"

describe("DirectionArrow", () => {
  it.each([0, 45, 90, 200, 270, 359])("points %s degrees clockwise from north", async (degrees) => {
    await render(<DirectionArrow degrees={degrees} size={12} color="black" testID="arrow" />)

    expect(arrowAngle("arrow")).toBeCloseTo(degrees, 5)
  })

  // A turned view is clipped by Android to its own rectangle in the drawing's size, which cut
  // sideways arrows to a sliver. Turning the drawing inside its own canvas cannot be clipped.
  it("turns inside the drawing, never by transforming its own view", async () => {
    await render(<DirectionArrow degrees={90} size={12} color="black" testID="arrow" />)

    expect(JSON.stringify(screen.getByTestId("arrow").props.style)).not.toContain("transform")
  })

  it("leaves room around the arrow for every turn", async () => {
    await render(<DirectionArrow degrees={135} size={12} color="black" testID="arrow" />)

    const [minX, minY, width, height] = [
      screen.getByTestId("arrow").props.minX,
      screen.getByTestId("arrow").props.minY,
      screen.getByTestId("arrow").props.vbWidth,
      screen.getByTestId("arrow").props.vbHeight,
    ]
    // The arrow spans 12 units about its centre (12, 12) at most; its canvas holds that with the stroke.
    expect(minX).toBeLessThanOrEqual(-1)
    expect(minY).toBeLessThanOrEqual(-1)
    expect(minX + width).toBeGreaterThanOrEqual(25)
    expect(minY + height).toBeGreaterThanOrEqual(25)
  })
})
