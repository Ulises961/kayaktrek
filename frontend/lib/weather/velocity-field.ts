// A wind or wave field as the animations read it, on web and mobile: one eastward and one
// northward value per cell of a regular grid.

import type { VelocityGridLayer } from "@/lib/types/ui"

export type VelocityField = {
  /** North-west corner, degrees. */
  north: number
  west: number
  south: number
  east: number
  nx: number
  ny: number
  /** Eastward (u) and northward (v) components in m/s, row-major from the NW corner; null = masked. */
  u: (number | null)[]
  v: (number | null)[]
}

// GRIB parameter numbers of the two components in the backend's grid.
const EASTWARD = 2
const NORTHWARD = 3

/** The field inside a two-layer grid, or null when the grid has nothing to draw. */
export function velocityFieldFromGrid(grid: VelocityGridLayer[]): VelocityField | null {
  const east = grid.find((layer) => layer.header.parameterNumber === EASTWARD)
  const north = grid.find((layer) => layer.header.parameterNumber === NORTHWARD)
  if (!east || !north) return null
  const { la1, lo1, dx, dy, nx, ny } = east.header
  return {
    north: la1,
    south: la1 - dy * (ny - 1),
    west: lo1,
    east: lo1 + dx * (nx - 1),
    nx,
    ny,
    u: east.data,
    v: north.data,
  }
}
