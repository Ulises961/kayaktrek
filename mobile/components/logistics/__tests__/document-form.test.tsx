import { fireEvent, render, screen } from "@testing-library/react-native"

import type { TravelDocument } from "@shared/dtos/travel-document"

import { DIALOG_ID, willPick } from "../../../test-utils/mock-date-dialog"
import { EditableCard } from "../../ui/editable-card"
import { Text } from "../../ui/text"
import { DocumentAddForm, DocumentEditFields } from "../document-form"

const permit: TravelDocument = {
  id: "01998e2a-0000-7000-8000-000000000001",
  type: "permit",
  name: "Park permit",
  date: "2026-07-10",
  expiryDate: "2026-07-20",
  confirmationNumber: "PX-123",
  url: "https://parks.example/permit",
  notes: "Show it at the gate.",
}

// The fields as the card of a saved document shows them: inside the card whose Save sends them.
async function renderEdit(document: TravelDocument = permit) {
  const onSave = jest.fn().mockResolvedValue(undefined)
  await render(
    <EditableCard
      testID="doc"
      title={document.name}
      editLabel="Edit document"
      canEdit
      form={<DocumentEditFields document={document} onSave={onSave} />}
    >
      <Text>Read</Text>
    </EditableCard>,
  )
  await fireEvent.press(screen.getByTestId("doc-edit"))
  return { onSave }
}

describe("DocumentEditFields", () => {
  it("starts from everything the document holds", async () => {
    await renderEdit()

    expect(screen.getByDisplayValue("Park permit")).toBeTruthy()
    expect(screen.getByDisplayValue("PX-123")).toBeTruthy()
    expect(screen.getByDisplayValue("https://parks.example/permit")).toBeTruthy()
    expect(screen.getByDisplayValue("Show it at the gate.")).toBeTruthy()
    expect(screen.getByText("10 Jul 2026")).toBeTruthy()
    expect(screen.getByText("20 Jul 2026")).toBeTruthy()
  })

  it("sends the fields as they stand, trimmed", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.changeText(screen.getByDisplayValue("Park permit"), "  Marine park permit  ")
    await fireEvent.press(screen.getByTestId("doc-save"))

    expect(onSave).toHaveBeenCalledWith({
      type: "permit",
      name: "Marine park permit",
      date: "2026-07-10",
      expiryDate: "2026-07-20",
      confirmationNumber: "PX-123",
      url: "https://parks.example/permit",
      notes: "Show it at the gate.",
    })
  })

  it("changes the type from its chips", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.press(screen.getByText("Insurance"))
    await fireEvent.press(screen.getByTestId("doc-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ type: "insurance" }))
  })

  it("sends an emptied field as empty, so what was saved can be removed", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.changeText(screen.getByDisplayValue("Show it at the gate."), "")
    await fireEvent.changeText(screen.getByDisplayValue("PX-123"), "")
    await fireEvent.press(screen.getByTestId("doc-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ notes: "", confirmationNumber: "" }))
  })

  it("moves a date from the phone's calendar and clears one with its own control", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.press(screen.getByTestId("document-form-date"))
    willPick("2026-07-12")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))
    await fireEvent.press(screen.getByLabelText("Clear the expiry date"))
    await fireEvent.press(screen.getByTestId("doc-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ date: "2026-07-12", expiryDate: "" }))
  })

  it("offers no clearing for a date that is not set", async () => {
    await renderEdit({ ...permit, date: null, expiryDate: null })

    expect(screen.queryByLabelText("Clear the date")).toBeNull()
    expect(screen.queryByLabelText("Clear the expiry date")).toBeNull()
  })

  it("does not send a document without a name, and says so", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.changeText(screen.getByDisplayValue("Park permit"), "   ")
    await fireEvent.press(screen.getByTestId("doc-save"))

    expect(onSave).not.toHaveBeenCalled()
    expect((await screen.findByTestId("doc-error")).props.children).toBe("Name is required.")
  })

  it("does not send an expiry before the date, and says so", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.press(screen.getByTestId("document-form-expiry"))
    willPick("2026-07-01")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))
    await fireEvent.press(screen.getByTestId("doc-save"))

    expect(onSave).not.toHaveBeenCalled()
    expect((await screen.findByTestId("doc-error")).props.children).toBe(
      "Expiry date must be on or after the document date.",
    )
  })
})

describe("DocumentAddForm", () => {
  async function renderAdd(props: Partial<React.ComponentProps<typeof DocumentAddForm>> = {}) {
    const onSubmit = jest.fn()
    const onCancel = jest.fn()
    await render(<DocumentAddForm submitting={false} error={null} onSubmit={onSubmit} onCancel={onCancel} {...props} />)
    return { onSubmit, onCancel }
  }

  it("cannot add a document that has no name yet", async () => {
    const { onSubmit } = await renderAdd()

    await fireEvent.press(screen.getByText("Add document"))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(screen.getByTestId("document-add-submit").props.accessibilityState?.disabled).toBe(true)
  })

  it("sends what was filled in and leaves the rest out rather than sending empty values", async () => {
    const { onSubmit } = await renderAdd()

    await fireEvent.changeText(screen.getByPlaceholderText("Name (e.g. Ferry booking)"), "  Hostel booking ")
    await fireEvent.press(screen.getByText("Add document"))

    expect(onSubmit).toHaveBeenCalledWith({
      type: "accommodation",
      name: "Hostel booking",
      date: undefined,
      expiryDate: undefined,
      confirmationNumber: undefined,
      url: undefined,
      notes: undefined,
    })
  })

  it("shows why an add failed, and holds the button while it is sent", async () => {
    await renderAdd({ error: "Could not add it.", submitting: true })

    expect(screen.getByTestId("document-add-error").props.children).toBe("Could not add it.")
    expect(screen.getByTestId("document-add-submit").props.accessibilityState?.disabled).toBe(true)
  })

  it("calls onCancel", async () => {
    const { onCancel } = await renderAdd()

    await fireEvent.press(screen.getByText("Cancel"))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
