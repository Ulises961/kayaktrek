import { fireEvent, render } from "@testing-library/react-native"

import { CreateAction } from "../create-action"

// A list screen's create button (M45). It sits inside the page, on its own row under the
// header and above the content, right-aligned as web's sits right of the page title. In the
// native header it read as part of the navigation chrome rather than of the page.
describe("CreateAction", () => {
  it("shows its label and runs its action when pressed", async () => {
    const onPress = jest.fn()
    const { getByText, getByTestId } = await render(
      <CreateAction label="New log" onPress={onPress} testID="new-log" />,
    )

    expect(getByText("New log")).toBeTruthy()
    await fireEvent.press(getByTestId("new-log"))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("is disabled, and ignores a press, when the action is unavailable", async () => {
    // Offline is the usual reason: creating needs the server on most list screens.
    const onPress = jest.fn()
    const { getByTestId } = await render(
      <CreateAction label="New log" onPress={onPress} disabled testID="new-log" />,
    )

    expect(getByTestId("new-log")).toBeDisabled()
    await fireEvent.press(getByTestId("new-log"))
    expect(onPress).not.toHaveBeenCalled()
  })

  it("can lead to a route instead of running a handler", async () => {
    const { getByTestId, getByText } = await render(
      <CreateAction label="New trip" href="/trips/new" testID="new-trip" />,
    )

    expect(getByText("New trip")).toBeTruthy()
    expect(getByTestId("new-trip")).not.toBeDisabled()
  })
})
