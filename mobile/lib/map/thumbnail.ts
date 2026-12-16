import { OSM_TILE_URL } from "./tiles"

// A still map for a listing card: the few proxied tiles behind a route, and the route's
// points laid over them, in Web Mercator like the tiles. No map instance per card.
export const TILE_SIZE = 256
// The closest a thumbnail goes, which also covers a route with no extent.
const MAX_ZOOM = 15

export type MapThumbnail = {
  zoom: number
  tiles: { url: string; left: number; top: number }[]
  /** The route in the box's own coordinates, in the order given. */
  points: [number, number][]
}

// A position on the whole world drawn as one tile (zoom 0).
function project([lat, lng]: [number, number]): [number, number] {
  const sin = Math.sin((lat * Math.PI) / 180)
  return [
    ((lng + 180) / 360) * TILE_SIZE,
    (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * TILE_SIZE,
  ]
}

/** The `width` × `height` map that frames `positions` ([lat, lng]) at least `padding` from its edges. */
export function mapThumbnail(
  positions: [number, number][],
  width: number,
  height: number,
  padding = 12,
): MapThumbnail {
  const world = positions.map(project)
  const xs = world.map(([x]) => x)
  const ys = world.map(([, y]) => y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]

  // An axis with no extent divides to Infinity, leaving the other one, or MAX_ZOOM, to decide.
  const fit = Math.min((width - 2 * padding) / (maxX - minX), (height - 2 * padding) / (maxY - minY))
  const zoom = Math.max(0, Math.min(MAX_ZOOM, Math.floor(Math.log2(fit))))
  const scale = 2 ** zoom

  const left = ((minX + maxX) / 2) * scale - width / 2
  const top = ((minY + maxY) / 2) * scale - height / 2

  const tiles: MapThumbnail["tiles"] = []
  for (let y = Math.floor(top / TILE_SIZE); y * TILE_SIZE < top + height; y++) {
    if (y < 0 || y >= scale) continue
    for (let x = Math.floor(left / TILE_SIZE); x * TILE_SIZE < left + width; x++) {
      const wrapped = ((x % scale) + scale) % scale
      tiles.push({
        url: OSM_TILE_URL.replace("{z}", `${zoom}`).replace("{x}", `${wrapped}`).replace("{y}", `${y}`),
        left: x * TILE_SIZE - left,
        top: y * TILE_SIZE - top,
      })
    }
  }

  return { zoom, tiles, points: world.map(([x, y]) => [x * scale - left, y * scale - top]) }
}
