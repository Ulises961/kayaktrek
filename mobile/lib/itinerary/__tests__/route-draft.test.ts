import type { Day } from "@shared/dtos/day"

import { dayStops, daysFromRoute, routeFromDays } from "../route-draft"
import { movePointWithinDay, orderedPoints, shiftDayEnd } from "../route-edits"

function point(id: string, dayId: string, nextId: string | null) {
  return { id, dayId, nextId, latitude: 42, longitude: 3, name: id, type: "stop" as const }
}

const PHOTO = { size: 1, name: "a.jpg", location: "a.jpg", isPublic: false }

// The shape the screen holds: each day its own points, the overnight stop with the arriving day.
const DAYS: Day[] = [
  { id: "d2", dayNumber: 2, points: [point("bay", "d2", "takeout"), point("camp", "d2", "bay"), point("takeout", "d2", null)] },
  { id: "d1", dayNumber: 1, points: [point("putin", "d1", "cape"), point("cape", "d1", null)] },
]

const ids = (day: Day | undefined) => day?.points?.map((p) => p.id)
const byId = (days: Day[], id: string) => days.find((day) => day.id === id)

describe("routeFromDays", () => {
  it("orders the whole route by day, following each day's own chain", () => {
    const route = routeFromDays(DAYS)

    expect(orderedPoints(route.points).map((p) => p.id)).toEqual(["putin", "cape", "camp", "bay", "takeout"])
    expect(route.days.find((day) => day.id === "d1")).toMatchObject({ startPointId: "putin", endPointId: "camp" })
  })
})

describe("daysFromRoute", () => {
  it("redraws the days from a rearranged route, keeping what the route does not carry", () => {
    const withPhoto = DAYS.map((day) => ({
      ...day,
      points: day.points?.map((p) => (p.id === "camp" ? { ...p, images: [PHOTO] } : p)),
    }))

    const days = daysFromRoute(withPhoto, shiftDayEnd(routeFromDays(withPhoto), "d1", 1))

    expect(ids(byId(days, "d1"))).toEqual(["putin", "cape", "camp"])
    expect(ids(byId(days, "d2"))).toEqual(["bay", "takeout"])
    expect(byId(days, "d1")).toMatchObject({ endPointId: "bay" })
    expect(byId(days, "d1")?.points?.map((p) => p.nextId)).toEqual(["cape", "camp", null])
    expect(byId(days, "d1")?.points?.[2].images).toEqual([PHOTO])
  })

  it("gives the same days back when nothing was changed", () => {
    const days = daysFromRoute(DAYS, routeFromDays(DAYS))

    expect(ids(byId(days, "d2"))).toEqual(["camp", "bay", "takeout"])
  })
})

describe("dayStops", () => {
  const rows = (dayId: string, route = routeFromDays(DAYS)) =>
    dayStops(route, dayId).map((stop) => [stop.point.id, stop.kind, stop.canMoveUp, stop.canMoveDown])

  it("lists a first day's points and, last, the overnight stop it ends at", () => {
    expect(rows("d1")).toEqual([
      ["putin", "via", false, true],
      ["cape", "via", true, false],
      ["camp", "end", false, false],
    ])
  })

  it("lists a later day from the overnight stop it starts at to the finish", () => {
    expect(rows("d2")).toEqual([
      ["camp", "start", false, false],
      ["bay", "via", false, true],
      ["takeout", "via", true, false],
    ])
  })

  it("ends a day at its own last point while the next day has none", () => {
    const route = routeFromDays([...DAYS, { id: "d3", dayNumber: 3, points: [] }])

    expect(rows("d2", route).at(-1)).toEqual(["takeout", "end", false, false])
    expect(rows("d3", route)).toEqual([])
  })

  it("follows a reorder", () => {
    const route = movePointWithinDay(routeFromDays(DAYS), "bay", 1)

    expect(rows("d2", route).map(([id]) => id)).toEqual(["camp", "takeout", "bay"])
  })
})
