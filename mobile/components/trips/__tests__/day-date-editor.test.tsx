import { fireEvent, render, screen, waitFor } from "@testing-library/react-native"
import { Alert } from "react-native"

import type { Day } from "@shared/dtos/day"

import { DIALOG_ID, willPick } from "../../../test-utils/mock-date-dialog"
import { saveDayDate } from "../../../lib/trips/day-date-edit"
import { DayDateEditor } from "../day-date-editor"

jest.mock("../../../lib/trips/day-date-edit", () => ({ saveDayDate: jest.fn() }))
const mockSaveDayDate = saveDayDate as jest.Mock

const days = [
  { id: "day-1", dayNumber: 1, date: "2026-12-01" },
  { id: "day-2", dayNumber: 2, date: null },
  { id: "day-3", dayNumber: 3, date: "2026-12-05" },
] as Day[]

async function renderEditor(dayId: string | null, handlers = { onClose: jest.fn(), onSaved: jest.fn() }) {
  await render(
    <DayDateEditor
      tripId="trip-1"
      days={days}
      dayId={dayId}
      tripDateFrom="2026-11-30"
      tripDateTo="2026-12-05"
      {...handlers}
    />,
  )
  return handlers
}

const shown = (id: string) => screen.getByTestId(id).props.children

beforeEach(() => {
  jest.restoreAllMocks()
  mockSaveDayDate.mockReset().mockResolvedValue("saved")
})

describe("DayDateEditor", () => {
  it("shows nothing until a day's date is being edited", async () => {
    await renderEditor(null)

    expect(screen.queryByTestId(DIALOG_ID.dialog)).toBeNull()
  })

  it("opens on the day's own date, floored by the earlier dated day and capped by the later one", async () => {
    await renderEditor("day-2")
    // Day 2 has no date, so it opens on the earliest it may take: the day after day 1.
    expect(shown(DIALOG_ID.value)).toBe("2026-12-02T00:00:00.000Z")
    expect(shown(DIALOG_ID.min)).toBe("2026-12-02T00:00:00.000Z")
    expect(shown(DIALOG_ID.max)).toBe("2026-12-04T00:00:00.000Z")
  })

  it("lets the last day go past the trip's end: it has no ceiling, the trip is extended to match", async () => {
    await renderEditor("day-3")

    expect(shown(DIALOG_ID.value)).toBe("2026-12-05T00:00:00.000Z")
    expect(shown(DIALOG_ID.max)).toBe("none")
  })

  it("dates the day with the chosen date and tells the screen to reload", async () => {
    willPick("2026-12-03")
    const { onSaved } = await renderEditor("day-2")

    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
    expect(mockSaveDayDate).toHaveBeenCalledWith({
      tripId: "trip-1",
      dayId: "day-2",
      date: "2026-12-03",
      tripDateTo: "2026-12-05",
    })
  })

  it("closes without saving when the dialog is dismissed", async () => {
    const { onClose, onSaved } = await renderEditor("day-2")

    await fireEvent.press(screen.getByTestId(DIALOG_ID.cancel))

    expect(onClose).toHaveBeenCalledTimes(1)
    expect(mockSaveDayDate).not.toHaveBeenCalled()
    expect(onSaved).not.toHaveBeenCalled()
  })

  it("closes, and does not reload, when the leader declines the trip's extension", async () => {
    mockSaveDayDate.mockResolvedValue("cancelled")
    const { onClose, onSaved } = await renderEditor("day-3")

    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(onSaved).not.toHaveBeenCalled()
  })

  it("says why when the date could not be saved, and does not claim it was", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined)
    mockSaveDayDate.mockRejectedValue(new Error("Could not reach the server."))
    const { onSaved, onClose } = await renderEditor("day-2")

    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    await waitFor(() => expect(alertSpy).toHaveBeenCalledWith("Couldn't save the date", "Could not reach the server."))
    expect(onSaved).not.toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
  })
})
