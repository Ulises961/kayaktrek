import type { Day } from "@shared/dtos/day"
import { addDaysIso } from "@shared/utils/date"

export type DayDateBounds = {
  /** Earliest date the day may take; undefined when nothing constrains it. */
  min: string | undefined
  /** Latest date the day may take; undefined when no later day is dated. */
  max: string | undefined
}

// Which dates a paddling day may be given. Days run in order, so a day cannot be dated on or
// before the nearest earlier dated day (undated days in between do not count), nor on or after
// the nearest later dated one. With nothing dated before it, the floor is the trip's own start.
// Web applies the floor the same way (`latestDatedSliceDate` + 1); the ceiling is added here
// because a day dated past its successor would leave the days out of order.
//
// There is deliberately no ceiling at the trip's end: a date past it is allowed and the caller
// extends the trip to match.
export function dayDateBounds(days: Day[], dayId: string, tripDateFrom: string | null): DayDateBounds {
  const ordered = [...days].sort((a, b) => a.dayNumber - b.dayNumber)
  const index = ordered.findIndex((day) => day.id === dayId)
  if (index === -1) return { min: undefined, max: undefined }

  const earlier = ordered
    .slice(0, index)
    .reverse()
    .find((day) => day.date)
  const later = ordered.slice(index + 1).find((day) => day.date)

  return {
    min: earlier?.date ? addDaysIso(earlier.date, 1) : (tripDateFrom ?? undefined),
    max: later?.date ? addDaysIso(later.date, -1) : undefined,
  }
}
