import { Alert } from "react-native"

import { saveDayDate } from "../day-date-edit"
import { updateDayDate, updateTrip } from "../actions"

jest.mock("../actions", () => ({ updateDayDate: jest.fn(), updateTrip: jest.fn() }))

const mockUpdateDayDate = updateDayDate as jest.Mock
const mockUpdateTrip = updateTrip as jest.Mock

// Answers the confirmation the way a person would: by pressing a button by its label.
function answer(label: "Extend trip" | "Cancel") {
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text === label)?.onPress?.()
  })
}

beforeEach(() => {
  jest.restoreAllMocks()
  mockUpdateDayDate.mockReset().mockResolvedValue(undefined)
  mockUpdateTrip.mockReset().mockResolvedValue({})
})

describe("saveDayDate", () => {
  it("dates the day and leaves the trip alone when the date is within it", async () => {
    const alertSpy = jest.spyOn(Alert, "alert")

    const result = await saveDayDate({ tripId: "trip-1", dayId: "day-2", date: "2026-12-04", tripDateTo: "2026-12-05" })

    expect(result).toBe("saved")
    expect(mockUpdateDayDate).toHaveBeenCalledWith("day-2", "2026-12-04")
    expect(mockUpdateTrip).not.toHaveBeenCalled()
    expect(alertSpy).not.toHaveBeenCalled()
  })

  it("accepts the trip's own last day without extending it", async () => {
    await saveDayDate({ tripId: "trip-1", dayId: "day-5", date: "2026-12-05", tripDateTo: "2026-12-05" })

    expect(mockUpdateTrip).not.toHaveBeenCalled()
  })

  it("asks before a date past the trip's end, naming the new end", async () => {
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined)

    void saveDayDate({ tripId: "trip-1", dayId: "day-6", date: "2026-12-07", tripDateTo: "2026-12-05" })

    expect(alertSpy).toHaveBeenCalledTimes(1)
    const [title, message] = alertSpy.mock.calls[0]
    expect(title).toBe("Extend the trip?")
    expect(message).toContain("7 Dec 2026")
    expect(mockUpdateDayDate).not.toHaveBeenCalled()
  })

  it("extends the trip's end to that date, then dates the day, once confirmed", async () => {
    answer("Extend trip")

    const result = await saveDayDate({ tripId: "trip-1", dayId: "day-6", date: "2026-12-07", tripDateTo: "2026-12-05" })

    expect(result).toBe("saved")
    expect(mockUpdateTrip).toHaveBeenCalledWith("trip-1", { dateTo: "2026-12-07" })
    expect(mockUpdateDayDate).toHaveBeenCalledWith("day-6", "2026-12-07")
    expect(mockUpdateTrip.mock.invocationCallOrder[0]).toBeLessThan(mockUpdateDayDate.mock.invocationCallOrder[0])
  })

  it("changes neither the trip nor the day when the extension is declined", async () => {
    answer("Cancel")

    const result = await saveDayDate({ tripId: "trip-1", dayId: "day-6", date: "2026-12-07", tripDateTo: "2026-12-05" })

    expect(result).toBe("cancelled")
    expect(mockUpdateTrip).not.toHaveBeenCalled()
    expect(mockUpdateDayDate).not.toHaveBeenCalled()
  })

  it("never asks when the trip has no end to extend", async () => {
    const alertSpy = jest.spyOn(Alert, "alert")

    await saveDayDate({ tripId: "trip-1", dayId: "day-1", date: "2027-01-01", tripDateTo: null })

    expect(alertSpy).not.toHaveBeenCalled()
    expect(mockUpdateDayDate).toHaveBeenCalledWith("day-1", "2027-01-01")
  })

  it("does not date the day when extending the trip fails", async () => {
    answer("Extend trip")
    mockUpdateTrip.mockRejectedValue(new Error("Could not reach the server."))

    await expect(
      saveDayDate({ tripId: "trip-1", dayId: "day-6", date: "2026-12-07", tripDateTo: "2026-12-05" }),
    ).rejects.toThrow("Could not reach the server.")
    expect(mockUpdateDayDate).not.toHaveBeenCalled()
  })

  it("passes on the server's refusal to date the day", async () => {
    mockUpdateDayDate.mockRejectedValue(new Error("Cannot modify an itinerary on a completed trip"))

    await expect(
      saveDayDate({ tripId: "trip-1", dayId: "day-2", date: "2026-12-04", tripDateTo: "2026-12-05" }),
    ).rejects.toThrow("completed trip")
  })
})
