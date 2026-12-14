import {
  type EditableRoute,
  applyArrangement,
  deletePoint,
  editPoint,
  insertionDayId,
  insertPoint,
  movePointByDrag,
  movePointToDay,
  movePointWithinDay,
  nearestPointInDay,
  orderedPoints,
  shiftDayEnd,
} from "../route-edits"

// A two-day route. The overnight stop (camp) ends day 1 and starts day 2; like
// every shared boundary it belongs to the arriving day (day-route.ts explains why).
function twoDayRoute(): EditableRoute {
  return {
    days: [
      { id: "d0", dayNumber: 0, date: null, startPointId: null, endPointId: null },
      { id: "d1", dayNumber: 1, date: "2026-10-01", startPointId: "putin", endPointId: "camp" },
      { id: "d2", dayNumber: 2, date: "2026-10-02", startPointId: "camp", endPointId: "takeout" },
    ],
    points: [
      point("putin", "d1", "00001000"),
      point("cape", "d1", "00002000"),
      point("camp", "d2", "00003000"),
      point("bay", "d2", "00004000"),
      point("takeout", "d2", "00005000"),
      point("unassigned", "d0", "00006000"),
    ],
  }
}

function point(id: string, dayId: string, orderKey: string) {
  return { id, dayId, orderKey, latitude: 42, longitude: 3, name: id, notes: null, type: "stop" }
}

function order(route: EditableRoute): string[] {
  return orderedPoints(route.points).map((p) => p.id)
}

function day(route: EditableRoute, id: string) {
  return route.days.find((d) => d.id === id)!
}

describe("editPoint", () => {
  it("changes a point's name, type and notes and nothing else", () => {
    const edited = editPoint(twoDayRoute(), "cape", { name: "Cap de Creus", notes: "Swell wraps round" })

    const cape = edited.points.find((p) => p.id === "cape")!
    expect(cape).toMatchObject({ name: "Cap de Creus", notes: "Swell wraps round", type: "stop" })
    expect(order(edited)).toEqual(order(twoDayRoute()))
  })

  // M34 WP1: dragging a marker repositions it without touching its order or day.
  it("changes a point's latitude and longitude and nothing else", () => {
    const edited = editPoint(twoDayRoute(), "cape", { latitude: 42.5, longitude: 3.2 })

    const cape = edited.points.find((p) => p.id === "cape")!
    expect(cape).toMatchObject({ latitude: 42.5, longitude: 3.2, name: "cape", dayId: "d1" })
    expect(order(edited)).toEqual(order(twoDayRoute()))
  })
})

describe("deletePoint", () => {
  it("removes a point inside a day", () => {
    const edited = deletePoint(twoDayRoute(), "cape")

    expect(order(edited)).toEqual(["putin", "camp", "bay", "takeout", "unassigned"])
    expect(day(edited, "d1")).toMatchObject({ startPointId: "putin", endPointId: "camp" })
  })

  // Rerouting past a planned camp: the next stop becomes the overnight stop.
  it("moves the overnight stop on to the next point when the camp is deleted", () => {
    const edited = deletePoint(twoDayRoute(), "camp")

    expect(day(edited, "d1")).toMatchObject({ startPointId: "putin", endPointId: "bay" })
    expect(day(edited, "d2")).toMatchObject({ startPointId: "bay", endPointId: "takeout" })
  })

  it("moves the put-in on when the first point is deleted", () => {
    const edited = deletePoint(twoDayRoute(), "putin")

    expect(day(edited, "d1").startPointId).toBe("cape")
  })
})

describe("insertPoint", () => {
  // "Add stop here": an emergency stop inside today's paddle.
  it("inserts a point after the chosen stop, in that day", () => {
    const stop = { id: "beach", latitude: 42.1, longitude: 3.1, name: "Beach", notes: null, type: "stop" }

    const edited = insertPoint(twoDayRoute(), "d1", "putin", stop)

    expect(order(edited)).toEqual(["putin", "beach", "cape", "camp", "bay", "takeout", "unassigned"])
    expect(edited.points.find((p) => p.id === "beach")!.dayId).toBe("d1")
    expect(day(edited, "d1")).toMatchObject({ startPointId: "putin", endPointId: "camp" })
  })

  it("extends the trip when a point is added after the last one", () => {
    const stop = { id: "extra", latitude: 42.2, longitude: 3.2, name: null, notes: null, type: "stop" }

    const edited = insertPoint(twoDayRoute(), "d2", "takeout", stop)

    expect(day(edited, "d2").endPointId).toBe("extra")
  })

  it("puts a point first in its day when there is nothing to put it after", () => {
    const stop = { id: "early", latitude: 42, longitude: 3, name: null, notes: null, type: "stop" }

    const edited = insertPoint(twoDayRoute(), "d1", null, stop)

    expect(order(edited)[0]).toBe("early")
    expect(day(edited, "d1").startPointId).toBe("early")
  })
})

describe("movePointToDay", () => {
  it("moves a point to the end of another day's own stops", () => {
    const edited = movePointToDay(twoDayRoute(), "cape", "d2")

    expect(order(edited)).toEqual(["putin", "camp", "bay", "takeout", "cape", "unassigned"])
    expect(edited.points.find((p) => p.id === "cape")!.dayId).toBe("d2")
    expect(day(edited, "d2").endPointId).toBe("cape")
  })
})

// M46: reordering is inside a day. The overnight stop a day starts from is where the day
// before ends, so it is moved from that day (shiftDayEnd), never by reordering.
describe("movePointWithinDay", () => {
  it("swaps two of a day's own points and leaves the overnight stops where they are", () => {
    const edited = movePointWithinDay(twoDayRoute(), "bay", 1)

    expect(order(edited)).toEqual(["putin", "cape", "camp", "takeout", "bay", "unassigned"])
    expect(day(edited, "d1").endPointId).toBe("camp")
    expect(day(edited, "d2")).toMatchObject({ startPointId: "camp", endPointId: "bay" })
  })

  it("makes the new finish a stop, as web does for every day boundary", () => {
    const route = twoDayRoute()
    route.points = route.points.map((p) => (p.id === "bay" ? { ...p, type: "position" } : p))

    const edited = movePointWithinDay(route, "bay", 1)

    expect(edited.points.find((p) => p.id === "bay")!.type).toBe("stop")
    expect(edited.points.find((p) => p.id === "takeout")!.type).toBe("position")
  })

  it("reorders the first day, whose first point no earlier day shares", () => {
    const edited = movePointWithinDay(twoDayRoute(), "cape", -1)

    expect(order(edited).slice(0, 3)).toEqual(["cape", "putin", "camp"])
    expect(day(edited, "d1").startPointId).toBe("cape")
  })

  it.each([
    ["the overnight stop the day starts from", "camp", 1],
    ["a point onto that overnight stop", "bay", -1],
    ["the first point of the route earlier", "putin", -1],
    ["the last point of a day later", "cape", 1],
  ] as const)("does not move %s", (_case, pointId, direction) => {
    const route = twoDayRoute()

    expect(movePointWithinDay(route, pointId, direction)).toBe(route)
  })
})

describe("shiftDayEnd", () => {
  it("ends the day one point later, taking the point from the next day", () => {
    const edited = shiftDayEnd(twoDayRoute(), "d1", 1)

    expect(day(edited, "d1").endPointId).toBe("bay")
    expect(day(edited, "d2")).toMatchObject({ startPointId: "bay", endPointId: "takeout" })
    expect(edited.points.find((p) => p.id === "camp")!.dayId).toBe("d1")
    expect(order(edited)).toEqual(order(twoDayRoute()))
  })

  it("ends the day one point earlier, handing the rest to the next day", () => {
    const edited = shiftDayEnd(twoDayRoute(), "d1", -1)

    expect(day(edited, "d1").endPointId).toBe("cape")
    expect(day(edited, "d2").startPointId).toBe("cape")
    expect(edited.points.find((p) => p.id === "camp")!.dayId).toBe("d2")
  })

  it("moves the stop type with the overnight stop", () => {
    const route = twoDayRoute()
    route.points = route.points.map((p) => (p.id === "cape" ? { ...p, type: "position" } : p))

    const edited = shiftDayEnd(route, "d1", -1)

    expect(edited.points.find((p) => p.id === "cape")!.type).toBe("stop")
    expect(edited.points.find((p) => p.id === "camp")!.type).toBe("position")
  })

  it("hands the tail of the route to a day that has no points yet", () => {
    const route = twoDayRoute()
    route.days.push({ id: "d3", dayNumber: 3, date: null, startPointId: null, endPointId: null })

    const edited = shiftDayEnd(route, "d2", -1)

    expect(day(edited, "d2").endPointId).toBe("bay")
    expect(day(edited, "d3")).toMatchObject({ startPointId: "bay", endPointId: "takeout" })
    expect(edited.points.find((p) => p.id === "unassigned")!.dayId).toBe("d0")
  })

  it.each([
    ["past the next day's last point", "d1", [1, 1, 1], "takeout"],
    ["onto the day's own first point", "d1", [-1, -1], "cape"],
  ] as const)("stops %s", (_case, dayId, steps, lastEnd) => {
    let route = twoDayRoute()
    for (const step of steps) route = shiftDayEnd(route, dayId, step)

    expect(day(route, dayId).endPointId).toBe(lastEnd)
  })

  it("has no end to move on the last day", () => {
    const route = twoDayRoute()

    expect(shiftDayEnd(route, "d2", -1)).toBe(route)
  })
})

describe("applyArrangement", () => {
  it("takes the order, days and types of the draft, and keeps the phone's newer details", () => {
    const current = editPoint(twoDayRoute(), "cape", { name: "Renamed since", latitude: 43 })
    const draft = shiftDayEnd(twoDayRoute(), "d1", -1)

    const applied = applyArrangement(current, draft)

    expect(day(applied, "d1").endPointId).toBe("cape")
    expect(applied.points.find((p) => p.id === "cape")).toMatchObject({ name: "Renamed since", latitude: 43 })
  })

  it("keeps a point added since the draft, where it was, and leaves out one deleted since", () => {
    const current = deletePoint(
      insertPoint(twoDayRoute(), "d2", "bay", {
        id: "new",
        latitude: 42,
        longitude: 3,
        name: "new",
        notes: null,
        type: "position",
      }),
      "cape",
    )

    const applied = applyArrangement(current, movePointWithinDay(twoDayRoute(), "bay", 1))

    expect(order(applied)).toEqual(["putin", "camp", "takeout", "bay", "new", "unassigned"])
  })

  // The screen's draft is built from the days it draws, which leave the staging day out.
  it("leaves unassigned points at the end of the route", () => {
    const draft = movePointWithinDay(deletePoint(twoDayRoute(), "unassigned"), "bay", 1)

    const applied = applyArrangement(twoDayRoute(), draft)

    expect(order(applied)).toEqual(["putin", "cape", "camp", "takeout", "bay", "unassigned"])
  })
})

describe("nearestPointInDay", () => {
  it("finds the day's point closest to a position", () => {
    const route = twoDayRoute()
    route.points = route.points.map((p) =>
      p.id === "cape" ? { ...p, latitude: 42.5, longitude: 3.5 } : p,
    )

    expect(nearestPointInDay(route, "d1", 42.49, 3.51)).toBe("cape")
  })

  it("only looks at that day's own points", () => {
    expect(nearestPointInDay(twoDayRoute(), "d1", 42, 3)).toMatch(/putin|cape/)
  })

  it("is null for a day with no points", () => {
    const route = twoDayRoute()
    route.days.push({ id: "d3", dayNumber: 3, date: null, startPointId: null, endPointId: null })

    expect(nearestPointInDay(route, "d3", 42, 3)).toBeNull()
  })
})

describe("order keys", () => {
  // The server rebuilds its linked list from these (spec §7.2), sorting them as
  // strings, so they must sort in the intended order as strings.
  it("re-keys the route so string order is route order", () => {
    const edited = insertPoint(twoDayRoute(), "d1", "putin", {
      id: "beach",
      latitude: 42,
      longitude: 3,
      name: null,
      notes: null,
      type: "stop",
    })

    const keys = orderedPoints(edited.points).map((p) => p.orderKey!)
    expect([...keys].sort()).toEqual(keys)
    expect(new Set(keys.map((key) => key.length)).size).toBe(1)
  })

  it("leaves Day 0's staging points out of the day boundaries", () => {
    const edited = deletePoint(twoDayRoute(), "cape")

    expect(day(edited, "d0")).toMatchObject({ startPointId: null, endPointId: null })
  })
})

// M34 WP1/WP3 (merged): dragging a point repositions it and reorders it to
// match its new geographic neighbours within its own day. Moving a point to a
// different day is out of scope here (left for the future day-boundaries work).
// M34 WP4: mid-route insertion's day rule, ported from web's M20 handleLegClick —
// the successor's day first, falling back to the predecessor's, falling back to
// Day 0. Mid-day the two agree; this only bites right at a day boundary.
describe("insertionDayId", () => {
  it("uses the shared day when predecessor and successor agree", () => {
    expect(insertionDayId(twoDayRoute(), "putin")).toBe("d1")
  })

  it("uses the successor's day when inserting right before a boundary stop", () => {
    // cape (d1) -> camp (d2, the boundary). Inserting after cape lands on the
    // day the boundary stop opens, not the one it closes.
    expect(insertionDayId(twoDayRoute(), "cape")).toBe("d2")
  })

  it("uses the predecessor's day when appending at the very end", () => {
    expect(insertionDayId(twoDayRoute(), "unassigned")).toBe("d0")
  })

  it("uses the first point's day when inserting with no predecessor", () => {
    expect(insertionDayId(twoDayRoute(), null)).toBe("d1")
  })

  it("falls back to Day 0 for a route with no points at all", () => {
    const empty: EditableRoute = {
      days: [{ id: "d0", dayNumber: 0, date: null, startPointId: null, endPointId: null }],
      points: [],
    }
    expect(insertionDayId(empty, null)).toBe("d0")
  })
})

describe("movePointByDrag", () => {
  it("repositions a point without reordering it, even dragged past its day's other points", () => {
    const route: EditableRoute = {
      days: [{ id: "d1", dayNumber: 1, date: null, startPointId: null, endPointId: null }],
      points: [
        { id: "a", dayId: "d1", orderKey: "00001000", latitude: 0, longitude: 0, name: "a", notes: null, type: "stop" },
        { id: "b", dayId: "d1", orderKey: "00002000", latitude: 0, longitude: 1, name: "b", notes: null, type: "stop" },
        { id: "c", dayId: "d1", orderKey: "00003000", latitude: 0, longitude: 2, name: "c", notes: null, type: "stop" },
      ],
    }

    // Dragging "a" out past "c" moves only its coordinates — order (and the
    // legs drawn from it) stays "a", "b", "c". Reordering an existing point
    // is out of scope for a drag; only an actual insertion re-derives order
    // (see movePointByDrag's own comment for why).
    const edited = movePointByDrag(route, "a", 0, 2.1)

    expect(orderedPoints(edited.points).map((p) => p.id)).toEqual(["a", "b", "c"])
    const a = edited.points.find((p) => p.id === "a")!
    expect(a).toMatchObject({ latitude: 0, longitude: 2.1, dayId: "d1" })
  })

  it("leaves the day unchanged — moving a point to a different day is out of scope here", () => {
    const edited = movePointByDrag(twoDayRoute(), "cape", 42, 3)

    expect(edited.points.find((p) => p.id === "cape")).toMatchObject({ dayId: "d1" })
  })
})
