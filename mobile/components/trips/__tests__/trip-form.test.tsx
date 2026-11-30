import { fireEvent, render, screen } from "@testing-library/react-native"

import { todayIso } from "@shared/utils/date"

import { DIALOG_ID, willPick } from "../../../test-utils/mock-date-dialog"
import { TripForm } from "../trip-form"

const trip = {
  destination: "Shetland",
  description: "Round Unst",
  dateFrom: "2026-12-01",
  dateTo: "2026-12-05",
}

async function renderForm(props: Partial<React.ComponentProps<typeof TripForm>> = {}) {
  const onSubmit = jest.fn()
  await render(<TripForm submitLabel="Save" submitting={false} error={null} onSubmit={onSubmit} {...props} />)
  return { onSubmit }
}

const shown = (id: string) => screen.getByTestId(id).props.children

describe("TripForm, editing a trip", () => {
  it("starts from the trip's own details", async () => {
    await renderForm({ initial: trip })

    expect(screen.getByDisplayValue("Shetland")).toBeTruthy()
    expect(screen.getByDisplayValue("Round Unst")).toBeTruthy()
    expect(screen.getByText("1 Dec 2026")).toBeTruthy()
    expect(screen.getByText("5 Dec 2026")).toBeTruthy()
  })

  it("sends what is on the form, and an emptied description as empty so it clears", async () => {
    const { onSubmit } = await renderForm({ initial: trip })

    await fireEvent.changeText(screen.getByDisplayValue("Round Unst"), "")
    await fireEvent.press(screen.getByTestId("trip-form-submit"))

    expect(onSubmit).toHaveBeenCalledWith({
      destination: "Shetland",
      description: "",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-05",
    })
  })

  it("calls onCancel when Cancel is pressed", async () => {
    const onCancel = jest.fn()
    await renderForm({ initial: trip, onCancel })

    await fireEvent.press(screen.getByTestId("trip-form-cancel"))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("has no Cancel on the create form", async () => {
    await renderForm()
    expect(screen.queryByTestId("trip-form-cancel")).toBeNull()
  })

  it("does not stop a trip that already started from keeping its start in the past", async () => {
    await renderForm({ initial: { ...trip, dateFrom: "2020-01-01" } })
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))

    expect(shown(DIALOG_ID.min)).toBe("none")
  })

  it("carries the end along when the start is moved past it, so the dates never cross", async () => {
    const { onSubmit } = await renderForm({ initial: trip })
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))
    willPick("2026-12-09")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await fireEvent.press(screen.getByTestId("trip-form-submit"))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ dateFrom: "2026-12-09", dateTo: "2026-12-09" }))
  })

  it("keeps the end where it is when the start moves but stays before it", async () => {
    const { onSubmit } = await renderForm({ initial: trip })
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))
    willPick("2026-12-03")
    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await fireEvent.press(screen.getByTestId("trip-form-submit"))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ dateFrom: "2026-12-03", dateTo: "2026-12-05" }))
  })

  it("floors the end date at the start", async () => {
    await renderForm({ initial: trip })
    await fireEvent.press(screen.getByTestId("trip-form-date-to"))

    expect(shown(DIALOG_ID.min)).toBe("2026-12-01T00:00:00.000Z")
  })
})

describe("TripForm, creating a trip", () => {
  it("does not let a new trip start before today", async () => {
    await renderForm()
    await fireEvent.press(screen.getByTestId("trip-form-date-from"))

    expect(shown(DIALOG_ID.min)).toBe(`${todayIso()}T00:00:00.000Z`)
  })

  it("leaves blank dates out rather than sending empty ones", async () => {
    const { onSubmit } = await renderForm()

    await fireEvent.press(screen.getByTestId("trip-form-submit"))

    expect(onSubmit).toHaveBeenCalledWith({
      destination: undefined,
      description: undefined,
      dateFrom: undefined,
      dateTo: undefined,
    })
  })
})
