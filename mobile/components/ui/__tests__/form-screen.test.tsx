import { fireEvent, render } from "@testing-library/react-native"

import { WithCachedSurfaces } from "../../../test-utils/cached-surfaces"
import { FormScreen } from "../form-screen"
import { Text } from "../text"

function isInside(node: { parent: unknown } | null, ancestor: unknown) {
  let current = node?.parent as { parent: unknown } | null
  while (current && current !== ancestor) current = current.parent as { parent: unknown } | null
  return current !== null
}

// Every create or edit form is its own screen (M45): the fields scroll, the submit is
// pinned full-width at the foot, and the header's back is the way out, so there is no
// Cancel button.
describe("FormScreen", () => {
  it("renders the fields and a submit that runs the form's action", async () => {
    const onSubmit = jest.fn()
    const { getByText, getByTestId } = await render(
      <FormScreen submitLabel="Create trip" onSubmit={onSubmit} submitTestID="submit">
        <Text>Destination</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    expect(getByText("Destination")).toBeTruthy()
    expect(getByText("Create trip")).toBeTruthy()
    await fireEvent.press(getByTestId("submit"))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  // Card by role: the fields sit on one card, as a record's detail does, not loose on the
  // page's background. A notice about the whole screen sits above the card, not on it.
  it("puts the fields on a card, with a page notice above it", async () => {
    const { getByTestId, getByText } = await render(
      <FormScreen submitLabel="Save" onSubmit={jest.fn()} before={<Text>Offline notice</Text>}>
        <Text>Field</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    const card = getByTestId("form-card")
    expect(isInside(getByText("Field"), card)).toBe(true)
    expect(isInside(getByText("Offline notice"), card)).toBe(false)
    expect(isInside(getByText("Offline notice"), getByTestId("form-scroll"))).toBe(true)
  })

  it("keeps the submit outside the scrolling fields, so it stays in view", async () => {
    const { getByTestId } = await render(
      <FormScreen submitLabel="Save" onSubmit={jest.fn()} submitTestID="submit">
        <Text>Field</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    const scroll = getByTestId("form-scroll")
    const submit = getByTestId("submit")
    let node = submit.parent
    while (node && node !== scroll) node = node.parent
    expect(node).toBeNull()
  })

  it("lets the first tap inside the fields land while the keyboard is open", async () => {
    const { getByTestId } = await render(
      <FormScreen submitLabel="Save" onSubmit={jest.fn()}>
        <Text>Field</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    expect(getByTestId("form-scroll").props.keyboardShouldPersistTaps).toBe("handled")
  })

  it("shows the in-progress label and blocks a second submit while saving", async () => {
    const onSubmit = jest.fn()
    const { getByText, getByTestId } = await render(
      <FormScreen
        submitLabel="Save"
        submittingLabel="Saving…"
        submitting
        onSubmit={onSubmit}
        submitTestID="submit"
      >
        <Text>Field</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    expect(getByText("Saving…")).toBeTruthy()
    expect(getByTestId("submit")).toBeDisabled()
    await fireEvent.press(getByTestId("submit"))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("can disable the submit for a reason of the form's own", async () => {
    const { getByTestId } = await render(
      <FormScreen submitLabel="Save" submitDisabled onSubmit={jest.fn()} submitTestID="submit">
        <Text>Field</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    expect(getByTestId("submit")).toBeDisabled()
  })

  it("shows the form's error beside the submit, where the eye is after pressing it", async () => {
    const { getByText } = await render(
      <FormScreen submitLabel="Save" onSubmit={jest.fn()} error="Could not reach the server.">
        <Text>Field</Text>
      </FormScreen>,
      { wrapper: WithCachedSurfaces },
    )

    expect(getByText("Could not reach the server.")).toBeTruthy()
  })
})
