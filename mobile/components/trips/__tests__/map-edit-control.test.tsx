import { fireEvent, render } from "@testing-library/react-native"

import { MapEditControl } from "../map-edit-control"

// The itinerary's switch between view and edit mode (M42), on the map since M43: it changes
// what the map does, so it sits with the map's other controls rather than in the trip header.
describe("MapEditControl", () => {
  it("offers Edit while viewing, and asks to switch to edit mode when pressed", async () => {
    const onToggle = jest.fn()
    const { getByText, queryByText, getByTestId } = await render(
      <MapEditControl editing={false} onToggle={onToggle} bottomInset={16} />,
    )

    expect(getByText("Edit")).toBeTruthy()
    expect(queryByText("Done")).toBeNull()
    await fireEvent.press(getByTestId("edit-mode-toggle"))

    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it("offers Done while editing, and asks to go back to view mode when pressed", async () => {
    const onToggle = jest.fn()
    const { getByText, queryByText, getByTestId } = await render(
      <MapEditControl editing onToggle={onToggle} bottomInset={16} />,
    )

    expect(getByText("Done")).toBeTruthy()
    expect(queryByText("Edit")).toBeNull()
    await fireEvent.press(getByTestId("edit-mode-toggle"))

    expect(onToggle).toHaveBeenCalledTimes(1)
  })

  it("says which way the next press goes, for a screen reader", async () => {
    const { getByTestId, rerender } = await render(
      <MapEditControl editing={false} onToggle={jest.fn()} bottomInset={16} />,
    )
    expect(getByTestId("edit-mode-toggle").props.accessibilityLabel).toBe("Edit the route")

    await rerender(<MapEditControl editing onToggle={jest.fn()} bottomInset={16} />)

    expect(getByTestId("edit-mode-toggle").props.accessibilityLabel).toBe("Finish editing the route")
  })

  it("sits the given distance above the bottom of the map, clear of the collapsed sheet", async () => {
    const { getByTestId } = await render(
      <MapEditControl editing={false} onToggle={jest.fn()} bottomInset={120} />,
    )

    expect(getByTestId("edit-mode-toggle")).toHaveStyle({ bottom: 120 })
  })
})
