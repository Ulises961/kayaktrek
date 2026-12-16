// M46: rearranging the route from the itinerary sheet. The sheet works on a copy of the route,
// built from the days the screen draws, and the map draws the copy until it is saved
// (applyArrangement) or discarded.

import type { Day } from "@shared/dtos/day"
import type { Point } from "@shared/dtos/point"
import { walkPoints } from "@shared/itinerary/linked-list"

import { numberedDays } from "./numbered-days"
import { type EditablePoint, type EditableRoute, arrangeRoute, orderedPoints } from "./route-edits"

export function routeFromDays(days: Day[]): EditableRoute {
  const numbered = numberedDays(days).flatMap((day) => (day.id ? [{ ...day, id: day.id }] : []))
  // A Map keeps the first place a point is listed and the last day that lists it: a shared
  // overnight stop belongs to the arriving day.
  const points = new Map<string, EditablePoint>()
  for (const day of numbered) {
    for (const point of walkPoints(day.points ?? [])) {
      if (!point.id) continue
      points.set(point.id, {
        id: point.id,
        dayId: day.id,
        orderKey: null,
        latitude: point.latitude ?? null,
        longitude: point.longitude ?? null,
        name: point.name ?? null,
        notes: point.notes ?? null,
        type: point.type ?? null,
      })
    }
  }
  return arrangeRoute(
    numbered.map((day) => ({
      id: day.id,
      dayNumber: day.dayNumber,
      date: day.date ?? null,
      startPointId: null,
      endPointId: null,
    })),
    [...points.values()],
  )
}

/** The screen's days as the rearranged route has them, photos and forecast kept. */
export function daysFromRoute(days: Day[], route: EditableRoute): Day[] {
  const originals = new Map(
    days.flatMap((day) => day.points ?? []).flatMap((point) => (point.id ? [[point.id, point] as const] : [])),
  )
  const inOrder = orderedPoints(route.points)

  return days.map((day) => {
    const arranged = route.days.find((candidate) => candidate.id === day.id)
    if (!arranged) return day
    const own = inOrder
      .filter((point) => point.dayId === day.id)
      .flatMap((point) => {
        const original = originals.get(point.id)
        return original ? [{ ...original, type: point.type as Point["type"] }] : []
      })
    return {
      ...day,
      startPointId: arranged.startPointId,
      endPointId: arranged.endPointId,
      points: own.map((point, index) => ({
        ...point,
        dayId: arranged.id,
        next: null,
        nextId: own[index + 1]?.id ?? null,
      })),
    }
  })
}

export type DayStop = {
  point: EditablePoint
  /** Its place along the whole route, from 1. */
  number: number
  /**
   * "start": the overnight stop the day sets off from. "end": where it stops, if a day follows.
   * "next": the following day's points past that stop, which the end can be moved onto.
   */
  kind: "start" | "via" | "end" | "next"
}

/** What one day is paddled through in order, followed by what the day after it is. */
export function dayStops(route: EditableRoute, dayId: string): DayStop[] {
  const days = numberedDays(route.days)
  const index = days.findIndex((day) => day.id === dayId)
  const inOrder = orderedPoints(route.points)
  const own = inOrder.filter((point) => point.dayId === dayId)
  if (index < 0 || own.length === 0) return []

  const next = days[index + 1]
  const following = next ? inOrder.filter((point) => point.dayId === next.id) : []
  const listed = [...own, ...following]
  // Until the next day has a point of its own, this one ends at its last.
  const end = !next ? -1 : following.length > 0 ? own.length : own.length - 1
  return listed.map((point, position) => ({
    point,
    number: inOrder.indexOf(point) + 1,
    kind:
      position === end
        ? "end"
        : end >= 0 && position > end
          ? "next"
          : index > 0 && position === 0
            ? "start"
            : "via",
  }))
}
