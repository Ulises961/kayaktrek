import { mapThumbnail, TILE_SIZE } from "../thumbnail"
import { OSM_TILE_URL } from "../tiles"

const WIDTH = 300
const HEIGHT = 112
const PADDING = 12

// Menorca's north coast, west to east: wider than it is tall.
const COAST: [number, number][] = [
  [40.05, 3.8],
  [40.06, 4.0],
  [40.0, 4.3],
]

const thumbnail = (positions = COAST) => mapThumbnail(positions, WIDTH, HEIGHT, PADDING)

const extent = (values: number[]) => Math.max(...values) - Math.min(...values)

// The slippy-map tile holding a place, as OpenStreetMap numbers them.
function tileOf([lat, lng]: [number, number], zoom: number) {
  const rad = (lat * Math.PI) / 180
  const n = 2 ** zoom
  return {
    x: Math.floor(((lng + 180) / 360) * n),
    y: Math.floor(((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * n),
  }
}

describe("mapThumbnail", () => {
  it("frames the route inside the box, as close in as whole zoom levels allow", () => {
    const { points } = thumbnail()
    const xs = points.map(([x]) => x)
    const ys = points.map(([, y]) => y)

    expect(Math.min(...xs)).toBeGreaterThanOrEqual(PADDING)
    expect(Math.max(...xs)).toBeLessThanOrEqual(WIDTH - PADDING)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(PADDING)
    expect(Math.max(...ys)).toBeLessThanOrEqual(HEIGHT - PADDING)
    // One level closer and it would not fit.
    const fills = extent(xs) * 2 > WIDTH - 2 * PADDING || extent(ys) * 2 > HEIGHT - 2 * PADDING
    expect(fills).toBe(true)
  })

  it("draws the route where the tiles have it", () => {
    const { points, tiles, zoom } = thumbnail()

    COAST.forEach((position, i) => {
      const { x, y } = tileOf(position, zoom)
      const tile = tiles.find((candidate) => candidate.url === urlOf(zoom, x, y))!
      const [px, py] = points[i]

      expect(px).toBeGreaterThanOrEqual(tile.left)
      expect(px).toBeLessThan(tile.left + TILE_SIZE)
      expect(py).toBeGreaterThanOrEqual(tile.top)
      expect(py).toBeLessThan(tile.top + TILE_SIZE)
    })
  })

  const urlOf = (zoom: number, x: number, y: number) =>
    OSM_TILE_URL.replace("{z}", `${zoom}`).replace("{x}", `${x}`).replace("{y}", `${y}`)

  it("covers the whole box with a handful of tiles", () => {
    const { tiles } = thumbnail()

    for (const [x, y] of [
      [0, 0],
      [WIDTH - 1, 0],
      [0, HEIGHT - 1],
      [WIDTH - 1, HEIGHT - 1],
    ]) {
      expect(
        tiles.some((t) => x >= t.left && x < t.left + TILE_SIZE && y >= t.top && y < t.top + TILE_SIZE),
      ).toBe(true)
    }
    expect(tiles.length).toBeLessThanOrEqual(6)
  })

  it("keeps north up and the route's proportions", () => {
    // At 60° north a degree of latitude is drawn twice as long as one of longitude.
    const [south, north, east] = thumbnail([
      [59.95, 10],
      [60.05, 10],
      [59.95, 10.1],
    ]).points

    expect(north[1]).toBeLessThan(south[1])
    expect((south[1] - north[1]) / (east[0] - south[0])).toBeCloseTo(2, 1)
  })

  it("stops zooming in for a route with no extent", () => {
    const { zoom, points } = thumbnail([
      [40, 4],
      [40, 4],
    ])

    expect(zoom).toBe(15)
    expect(points[0][0]).toBeCloseTo(WIDTH / 2)
    expect(points[0][1]).toBeCloseTo(HEIGHT / 2)
  })

  it("leaves off the rows past the top of the world, repeating it sideways", () => {
    const { zoom, tiles } = mapThumbnail([[84, -170], [80, 170]], 300, 112)

    expect(zoom).toBe(0)
    expect(tiles.length).toBeGreaterThan(1)
    // The whole world is one tile: only its copies side by side, none above or below.
    expect(new Set(tiles.map((tile) => tile.url))).toEqual(
      new Set([OSM_TILE_URL.replace("{z}", "0").replace("{x}", "0").replace("{y}", "0")]),
    )
    expect(new Set(tiles.map((tile) => tile.top)).size).toBe(1)
  })
})
