import { z } from "zod"

import { velocityFieldFromGrid, type VelocityField } from "@shared/weather/velocity-field"

import { apiGet } from "../api/client"

// The wind-vectors / wave-vectors endpoints (backend/Resources/sea_resource.py)
// return a GRIB-style grid: two layers, eastward then northward,
// each a flat row-major array starting at the north-west corner. A `null` cell
// is masked (land, for waves) and must spawn no particle.
//
// Parsed here rather than reusing frontend's `VelocityGridData` because that is
// a bare interface (no runtime check), and its `source` union ("station" |
// "manual") describes tidal data, not these endpoints, which send "weather" or
// "marine".
const GridHeaderSchema = z.object({
  la1: z.number(),
  la2: z.number(),
  lo1: z.number(),
  lo2: z.number(),
  nx: z.number().int().positive(),
  ny: z.number().int().positive(),
  dx: z.number(),
  dy: z.number(),
  parameterNumber: z.number(),
})

const GridLayerSchema = z.object({
  header: GridHeaderSchema,
  data: z.array(z.number().nullable()),
})

const VelocityResponseSchema = z.object({
  source: z.string().optional(),
  grid: z.array(GridLayerSchema),
})

export type { VelocityField }

async function fetchVectors(dayId: string, hour: number, endpoint: string): Promise<VelocityField | null> {
  const raw = await apiGet<unknown>(`/api/day/${dayId}/${endpoint}?hour=${hour}`)
  const { grid } = VelocityResponseSchema.parse(raw)

  // The backend sends an empty grid when the day has no forecast for this field —
  // nothing to draw, which is not a failure.
  if (grid.length === 0) return null

  const field = velocityFieldFromGrid(grid)
  if (field === null) {
    throw new Error(`${endpoint} grid is missing its eastward or northward component`)
  }

  const cells = field.nx * field.ny
  if (field.u.length !== cells || field.v.length !== cells) {
    throw new Error(`${endpoint} grid has ${field.u.length}/${field.v.length} cells, expected ${cells}`)
  }

  return field
}

// GET /api/v1/day/<id>/wind-vectors?hour=<0-23> — km/h forecast converted to m/s.
export function fetchWindVectors(dayId: string, hour: number): Promise<VelocityField | null> {
  return fetchVectors(dayId, hour, "wind-vectors")
}

// GET /api/v1/day/<id>/wave-vectors?hour=<0-23> — wave height stands in for speed,
// land cells masked.
export function fetchWaveVectors(dayId: string, hour: number): Promise<VelocityField | null> {
  return fetchVectors(dayId, hour, "wave-vectors")
}
