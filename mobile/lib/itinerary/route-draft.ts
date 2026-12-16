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

export type DaySection = {
  dayId: string
  dayNumber: number
  /** The day's own points, from the overnight stop it sets off from. */
  points: { point: EditablePoint; number: number }[]
}

/** The route day by day, each point numbered along the whole of it, from 1. */
export function daySections(route: EditableRoute): DaySection[] {
  const inOrder = orderedPoints(route.points)
  return numberedDays(route.days).map((day) => ({
    dayId: day.id,
    dayNumber: day.dayNumber,
    points: inOrder.flatMap((point, index) => (point.dayId === day.id ? [{ point, number: index + 1 }] : [])),
  }))
}
