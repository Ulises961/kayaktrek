import type { Day } from "@shared/dtos/day"

import { dayDateBounds } from "../day-date-bounds"

function day(dayNumber: number, date: string | null): Day {
  return { id: `day-${dayNumber}`, dayNumber, date } as Day
}

describe("dayDateBounds", () => {
  const days = [day(1, "2026-12-01"), day(2, null), day(3, null), day(4, "2026-12-06")]

  it("floors the first day at the trip's start and leaves it no ceiling when nothing follows it dated", () => {
    expect(dayDateBounds([day(1, null), day(2, null)], "day-1", "2026-12-01")).toEqual({
      min: "2026-12-01",
      max: undefined,
    })
  })

  it("floors a day at the one after the nearest earlier dated day, skipping undated days between", () => {
    expect(dayDateBounds(days, "day-3", "2026-12-01").min).toBe("2026-12-02")
  })

  it("caps a day at the one before the nearest later dated day, so the days stay in order", () => {
    expect(dayDateBounds(days, "day-2", "2026-12-01").max).toBe("2026-12-05")
    expect(dayDateBounds(days, "day-3", "2026-12-01").max).toBe("2026-12-05")
  })

  it("does not look at its own date: a dated day can be moved within its neighbours", () => {
    expect(dayDateBounds(days, "day-4", "2026-12-01")).toEqual({ min: "2026-12-02", max: undefined })
  })

  it("has no floor at all when the trip has no start and no earlier day is dated", () => {
    expect(dayDateBounds([day(1, null)], "day-1", null).min).toBeUndefined()
  })

  it("orders by day number, not by the order the days arrive in", () => {
    const shuffled = [days[3], days[0], days[2], days[1]]
    expect(dayDateBounds(shuffled, "day-3", "2026-12-01")).toEqual({
      min: "2026-12-02",
      max: "2026-12-05",
    })
  })

  it("answers nothing for a day that is not on the trip", () => {
    expect(dayDateBounds(days, "missing", "2026-12-01")).toEqual({ min: undefined, max: undefined })
  })
})
