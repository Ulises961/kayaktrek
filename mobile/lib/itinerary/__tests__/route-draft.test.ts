import type { Day } from "@shared/dtos/day"

import { daySections, daysFromRoute, routeFromDays } from "../route-draft"
import { orderedPoints, startDayAt } from "../route-edits"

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

    const days = daysFromRoute(withPhoto, startDayAt(routeFromDays(withPhoto), "d2", "bay"))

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

describe("a day or point the server has not fully filled in", () => {
  // A point added offline can lack its position and name, and a day can arrive with no points.
  const SPARSE: Day[] = [
    { dayNumber: 3 },
    { id: "d1", dayNumber: 1, points: [{ id: "bare", nextId: null }, { nextId: null }] },
    { id: "d2", dayNumber: 2 },
  ] as Day[]

  it("builds the route from what there is", () => {
    const route = routeFromDays(SPARSE)

    expect(route.days.map((day) => day.id)).toEqual(["d1", "d2"])
    expect(route.points).toEqual([
      expect.objectContaining({ id: "bare", latitude: null, longitude: null, name: null, notes: null, type: null }),
    ])
  })

  it("leaves alone a day the route does not hold, and drops a point no day lists", () => {
    const route = routeFromDays(SPARSE)
    const unknown = { ...route.points[0], id: "elsewhere", nextId: null }

    const days = daysFromRoute(SPARSE, { ...route, points: [...route.points, unknown] })

    expect(days[0]).toBe(SPARSE[0])
    expect(ids(byId(days, "d1"))).not.toContain("elsewhere")
    expect(ids(byId(days, "d2"))).toEqual([])
  })
})

describe("daySections", () => {
  it("lists each day in turn with its own points, numbered along the whole route", () => {
    const route = routeFromDays([...DAYS, { id: "d3", dayNumber: 3, points: [] }])

    expect(
      daySections(route).map((section) => [section.dayNumber, section.points.map((p) => [p.point.id, p.number])]),
    ).toEqual([
      [1, [["putin", 1], ["cape", 2]]],
      [2, [["camp", 3], ["bay", 4], ["takeout", 5]]],
      [3, []],
    ])
  })
})
