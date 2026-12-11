import { fireEvent, render, screen } from "@testing-library/react-native"

import { todayIso } from "@shared/utils/date"

import { DIALOG_ID, willPick } from "../../../test-utils/mock-date-dialog"
import { EditableCard } from "../../ui/editable-card"
import { Text } from "../../ui/text"
import { TripEditFields, TripForm } from "../trip-form"

const trip = {
  destination: "Shetland",
  description: "Round Unst",
  dateFrom: "2026-12-01",
  dateTo: "2026-12-05",
}

const shown = (id: string) => screen.getByTestId(id).props.children

// The fields as the Details tab shows them: inside the card whose Save sends them.
async function renderEdit(initial = trip) {
  const onSave = jest.fn().mockResolvedValue(undefined)
  await render(
    <EditableCard
      testID="trip"
      title="Trip details"
      editLabel="Edit trip"
      canEdit
      form={<TripEditFields initial={initial} onSave={onSave} />}
    >
      <Text>Read</Text>
    </EditableCard>,
  )
  await fireEvent.press(screen.getByTestId("trip-edit"))
  return { onSave }
}

describe("TripEditFields, editing a trip", () => {
  it("starts from the trip's own details", async () => {
    await renderEdit()

    expect(screen.getByDisplayValue("Shetland")).toBeTruthy()
    expect(screen.getByDisplayValue("Round Unst")).toBeTruthy()
    expect(screen.getByText("1 Dec 2026")).toBeTruthy()
    expect(screen.getByText("5 Dec 2026")).toBeTruthy()
  })

  it("sends what is on the form, and an emptied description as empty so it clears", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.changeText(screen.getByDisplayValue("Round Unst"), "")
    await fireEvent.press(screen.getByTestId("trip-save"))

    expect(onSave).toHaveBeenCalledWith({
      destination: "Shetland",
      description: "",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-05",
    })
  })

  it("does not stop a trip that already started from keeping its start in the past", async () => {
    await renderEdit({ ...trip, dateFrom: "2020-01-01" })
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))

    expect(shown(DIALOG_ID.min)).toBe("none")
  })

  // Postponing a trip moves the start past the old end and then chooses the end again; the
  // server refuses a start after the stored end, so the form never sends that pair.
  it("clears the end when the start is moved past it", async () => {
    await renderEdit()
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))
    willPick("2026-12-09")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    expect(screen.queryByText("5 Dec 2026")).toBeNull()
    expect(screen.getByText("Choose an end date")).toBeTruthy()
  })

  it("does not save until the new end is chosen, and says why", async () => {
    const { onSave } = await renderEdit()
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))
    willPick("2026-12-09")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await fireEvent.press(screen.getByTestId("trip-save"))

    expect(onSave).not.toHaveBeenCalled()
    expect((await screen.findByTestId("trip-error")).props.children).toBe("Choose the new end date.")
  })

  it("saves both dates once the new end is chosen, which cannot precede the new start", async () => {
    const { onSave } = await renderEdit()
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))
    willPick("2026-12-09")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await fireEvent.press(screen.getByTestId("trip-form-date-to"))
    expect(shown(DIALOG_ID.min)).toBe("2026-12-09T00:00:00.000Z")
    willPick("2026-12-13")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))
    await fireEvent.press(screen.getByTestId("trip-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dateFrom: "2026-12-09", dateTo: "2026-12-13" }))
  })

  it("keeps the end where it is when the start moves but stays before it", async () => {
    const { onSave } = await renderEdit()
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))
    willPick("2026-12-03")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await fireEvent.press(screen.getByTestId("trip-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ dateFrom: "2026-12-03", dateTo: "2026-12-05" }))
  })

  it("floors the end date at the start", async () => {
    await renderEdit()
    await fireEvent.press(screen.getByTestId("trip-form-date-to"))

    expect(shown(DIALOG_ID.min)).toBe("2026-12-01T00:00:00.000Z")
  })
})

describe("TripForm, creating a trip", () => {
  async function renderCreate() {
    const onSubmit = jest.fn()
    await render(<TripForm submitLabel="Create trip" submitting={false} error={null} onSubmit={onSubmit} />)
    return { onSubmit }
  }

  it("does not let a new trip start before today", async () => {
    await renderCreate()
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))

    expect(shown(DIALOG_ID.min)).toBe(`${todayIso()}T00:00:00.000Z`)
  })

  it("leaves blank dates out rather than sending empty ones", async () => {
    const { onSubmit } = await renderCreate()

    await fireEvent.press(screen.getByTestId("trip-form-submit"))

    expect(onSubmit).toHaveBeenCalledWith({
      destination: undefined,
      description: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    })
  })

  it("shows the reason a create failed, and holds the button while it is sent", async () => {
    await render(
      <TripForm submitLabel="Create trip" submitting error="Couldn't create." onSubmit={jest.fn()} />,
    )

    expect(screen.getByTestId("trip-form-error").props.children).toBe("Couldn't create.")
    expect(screen.getByText("Saving…")).toBeTruthy()
  })
})
