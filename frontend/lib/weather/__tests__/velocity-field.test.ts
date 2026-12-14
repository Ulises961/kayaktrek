import { describe, expect, it } from "vitest"
import type { VelocityGridLayer } from "@/lib/types/ui"
import { velocityFieldFromGrid } from "../velocity-field"

const header = {
  parameterUnit: "m.s-1",
  parameterCategory: 2,
  parameterNumberName: "component",
  la1: 55,
  la2: 53,
  lo1: -6,
  lo2: -3,
  nx: 2,
  ny: 2,
  dx: 3,
  dy: 2,
}
const east: VelocityGridLayer = { header: { ...header, parameterNumber: 2 }, data: [1, 2, null, 4] }
const north: VelocityGridLayer = {
  header: { ...header, parameterNumber: 3 },
  data: [5, 6, null, 8],
}

describe("velocityFieldFromGrid", () => {
  it("reads the corners, the size and both components, keeping masked cells masked", () => {
    expect(velocityFieldFromGrid([east, north])).toEqual({
      north: 55,
      south: 53,
      west: -6,
      east: -3,
      nx: 2,
      ny: 2,
      u: [1, 2, null, 4],
      v: [5, 6, null, 8],
    })
  })

  it("tells the components apart by their number, not their order", () => {
    expect(velocityFieldFromGrid([north, east])?.u).toEqual(east.data)
  })

  it("is null when there is nothing to draw: an empty grid, or a component missing", () => {
    expect(velocityFieldFromGrid([])).toBeNull()
    expect(velocityFieldFromGrid([east])).toBeNull()
  })
})
