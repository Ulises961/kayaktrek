// A wind or wave field as the animations read it, on web and mobile: one eastward and one
// northward value per cell of a regular grid.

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

type GridComponent = {
  header: {
    parameterNumber: number
    la1: number
    la2: number
    lo1: number
    lo2: number
    nx: number
    ny: number
  }
  data: (number | null)[]
}

/** The field inside the backend's two-layer grid, or null when the grid has nothing to draw. */
export function velocityFieldFromGrid(grid: GridComponent[]): VelocityField | null {
  const east = grid.find((layer) => layer.header.parameterNumber === EASTWARD)
  const north = grid.find((layer) => layer.header.parameterNumber === NORTHWARD)
  if (!east || !north) return null
  const { la1, la2, lo1, lo2, nx, ny } = east.header
  return { north: la1, south: la2, west: lo1, east: lo2, nx, ny, u: east.data, v: north.data }
}
