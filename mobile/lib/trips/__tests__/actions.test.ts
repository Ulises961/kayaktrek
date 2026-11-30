import { apiPatch, apiPost, apiPut } from "../../api/client"
import { TRIP_STATE } from "@shared/dtos/trip"

import {
  createTrip,
  refreshDayWeather,
  saveShoreContact,
  startTrip,
  updateDayDate,
  updateTrip,
} from "../actions"

jest.mock("../../api/client", () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPatch: jest.fn(),
  apiPut: jest.fn(),
  apiDelete: jest.fn(),
}))

const mockApiPost = apiPost as jest.Mock
const mockApiPatch = apiPatch as jest.Mock
const mockApiPut = apiPut as jest.Mock

beforeEach(() => {
  mockApiPost.mockReset()
  mockApiPatch.mockReset()
  mockApiPut.mockReset()
})

describe("updateTrip", () => {
  it("patches only the fields it is given", async () => {
    mockApiPatch.mockResolvedValue({})
    await updateTrip("trip-1", { destination: "Unst", dateTo: "2026-12-09" })
    expect(mockApiPatch).toHaveBeenCalledWith("/api/trip/trip-1", {
      destination: "Unst",
      dateTo: "2026-12-09",
    })
  })

  it("refuses an end before the start without calling the server", async () => {
    await expect(
      updateTrip("trip-1", { dateFrom: "2026-12-05", dateTo: "2026-12-01" }),
    ).rejects.toThrow("End date must be on or after the start date.")
    expect(mockApiPatch).not.toHaveBeenCalled()
  })

  it("propagates the server's refusal, such as an end before the stored start", async () => {
    mockApiPatch.mockRejectedValue(new Error("date_to must be on or after date_from"))
    await expect(updateTrip("trip-1", { dateTo: "2026-11-01" })).rejects.toThrow("date_to must be")
  })
})

describe("updateDayDate", () => {
  it("patches the day's date", async () => {
    mockApiPatch.mockResolvedValue({})
    await updateDayDate("day-1", "2026-12-03")
    expect(mockApiPatch).toHaveBeenCalledWith("/api/day/day-1", { date: "2026-12-03" })
  })

  it("propagates the server's refusal", async () => {
    mockApiPatch.mockRejectedValue(new Error("Cannot modify an itinerary on a completed trip"))
    await expect(updateDayDate("day-1", "2026-12-03")).rejects.toThrow("completed trip")
  })
})

describe("saveShoreContact", () => {
  it("puts the four shore contact fields and nothing else, so the shuttle notes are left alone", async () => {
    mockApiPut.mockResolvedValue({})
    await saveShoreContact("trip-1", {
      shoreContactName: "Ana",
      shoreContactEmail: "ana@example.com",
      shoreContactPhone: "+34 600 000 000",
      shoreContactRelationship: "Sister",
    })
    expect(mockApiPut).toHaveBeenCalledWith("/api/logistics/trip-1", {
      shoreContactName: "Ana",
      shoreContactEmail: "ana@example.com",
      shoreContactPhone: "+34 600 000 000",
      shoreContactRelationship: "Sister",
    })
  })

  it("sends a blank field as null, which the server clears, rather than an empty email it would refuse", async () => {
    mockApiPut.mockResolvedValue({})
    await saveShoreContact("trip-1", {
      shoreContactName: "Ana",
      shoreContactEmail: "",
      shoreContactPhone: "",
      shoreContactRelationship: "",
    })
    expect(mockApiPut).toHaveBeenCalledWith("/api/logistics/trip-1", {
      shoreContactName: "Ana",
      shoreContactEmail: null,
      shoreContactPhone: null,
      shoreContactRelationship: null,
    })
  })

  it("refuses a malformed email before it reaches the server", async () => {
    await expect(saveShoreContact("trip-1", { shoreContactEmail: "ana@" })).rejects.toThrow(
      "Enter a valid email address.",
    )
    expect(mockApiPut).not.toHaveBeenCalled()
  })

  it("propagates the server's refusal", async () => {
    mockApiPut.mockRejectedValue(new Error("Only the trip leader can update 'shore_contact_name'"))
    await expect(saveShoreContact("trip-1", { shoreContactName: "Ana" })).rejects.toThrow("leader")
  })
})

describe("refreshDayWeather", () => {
  it("posts to /api/day/<id>/weather/refresh", async () => {
    mockApiPost.mockResolvedValue({ taskId: "task-1" })
    await refreshDayWeather("day-1")
    expect(mockApiPost).toHaveBeenCalledWith("/api/day/day-1/weather/refresh", {})
  })

  it("propagates the 403 premium-entitlement message unchanged", async () => {
    mockApiPost.mockRejectedValue(new Error("Weather refresh requires a premium plan"))
    await expect(refreshDayWeather("day-1")).rejects.toThrow("premium plan")
  })

  it("propagates the 429 cooldown message unchanged", async () => {
    mockApiPost.mockRejectedValue(
      new Error("Weather was just refreshed for this day — try again shortly"),
    )
    await expect(refreshDayWeather("day-1")).rejects.toThrow("try again shortly")
  })
})

describe("createTrip", () => {
  it("posts the fields to /api/trip/create and returns the new trip's id", async () => {
    mockApiPost.mockResolvedValue({ id: "trip-1" })
    const id = await createTrip({
      destination: "Shetland",
      description: "Week round Unst",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-05",
    })
    expect(id).toBe("trip-1")
    expect(mockApiPost).toHaveBeenCalledWith("/api/trip/create", {
      destination: "Shetland",
      description: "Week round Unst",
      dateFrom: "2026-12-01",
      dateTo: "2026-12-05",
    })
  })

  it("refuses an end date before the start date without calling the server", async () => {
    await expect(
      createTrip({ destination: "Shetland", dateFrom: "2026-12-05", dateTo: "2026-12-01" }),
    ).rejects.toThrow("End date must be on or after the start date.")
    expect(mockApiPost).not.toHaveBeenCalled()
  })

  it("propagates the server's refusal unchanged", async () => {
    mockApiPost.mockRejectedValue(new Error("Database integrity constraint violated"))
    await expect(createTrip({ destination: "Shetland" })).rejects.toThrow("integrity")
  })
})

describe("startTrip", () => {
  it("posts the happening state to /api/trip/<id>/state", async () => {
    mockApiPost.mockResolvedValue({})
    await startTrip("trip-1")
    expect(mockApiPost).toHaveBeenCalledWith("/api/trip/trip-1/state", {
      state: TRIP_STATE.HAPPENING,
    })
  })

  it("propagates the server's reason for refusing the transition", async () => {
    mockApiPost.mockRejectedValue(new Error("Cannot transition from past to happening"))
    await expect(startTrip("trip-1")).rejects.toThrow("Cannot transition")
  })
})
