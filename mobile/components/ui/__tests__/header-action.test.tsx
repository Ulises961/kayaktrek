import { fireEvent, render } from "@testing-library/react-native"

import { HeaderAction } from "../header-action"

// The create button of a list screen (M45): web puts it right of the page title, and on a
// phone the title lives in the native header, so it sits there too.
describe("HeaderAction", () => {
  it("shows its label and runs its action when pressed", async () => {
    const onPress = jest.fn()
    const { getByText, getByTestId } = await render(
      <HeaderAction label="New log" onPress={onPress} testID="new-log" />,
    )

    expect(getByText("New log")).toBeTruthy()
    await fireEvent.press(getByTestId("new-log"))
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it("is disabled, and ignores a press, when the action is unavailable", async () => {
    // Offline is the usual reason: creating needs the server on most list screens.
    const onPress = jest.fn()
    const { getByTestId } = await render(
      <HeaderAction label="New log" onPress={onPress} disabled testID="new-log" />,
    )

    expect(getByTestId("new-log")).toBeDisabled()
    await fireEvent.press(getByTestId("new-log"))
    expect(onPress).not.toHaveBeenCalled()
  })

  it("can lead to a route instead of running a handler", async () => {
    const { getByTestId, getByText } = await render(
      <HeaderAction label="New trip" href="/trips/new" testID="new-trip" />,
    )

    expect(getByText("New trip")).toBeTruthy()
    expect(getByTestId("new-trip")).not.toBeDisabled()
  })
})
