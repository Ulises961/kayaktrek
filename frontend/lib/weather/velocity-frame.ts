import {
  pixelsPerMetre,
  projectLngLat,
  visibleBounds,
  type MapViewState,
} from "../map/project-lng-lat"
import { createParticles, stepParticles, type Particle } from "./advection"
import { discOnScreen } from "./forecast-cell"
import type { VelocityField } from "./velocity-field"

// One animation frame of the velocity overlay, as pure functions — the Skia component
// only owns the clock and the canvas. Positions are projected locally (see
// project-lng-lat.ts) because this runs for every particle on every frame.

// How long a particle lives, in real seconds, before it respawns elsewhere.
const DEFAULT_LIFE_SECONDS = 8
// Particles this far (px) outside the screen are still drawn, so a streak does not pop in at the edge.
const OFFSCREEN_MARGIN_PX = 16
// Particles live in the screen's area plus this much all round — a margin for streaks that
// begin just off the edge, not a second screen's worth of particles nobody can see.
export const AREA_PADDING_PX = 24
// Each particle drags a trail this many seconds of its own travel behind it, clamped so a
// light breeze still shows and a gale does not smear across the map.
export const DEFAULT_TRAIL_SECONDS = 0.35
export const MIN_TRAIL_PX = 4
export const MAX_TRAIL_PX = 40

export type ScreenPoint = { x: number; y: number }
/** One particle's trail: its tip, its head, and the flow speed under it. */
export type Segment = [from: ScreenPoint, to: ScreenPoint, metresPerSecond: number]

/** Mean wind (or wave) magnitude in m/s over the unmasked cells, 0 if there are none. */
export function meanSpeed(field: VelocityField): number {
  let total = 0
  let cells = 0
  for (let i = 0; i < field.u.length; i++) {
    const u = field.u[i]
    const v = field.v[i]
    if (u === null || v === null) continue
    total += Math.hypot(u, v)
    cells++
  }
  return cells === 0 ? 0 : total / cells
}

/**
 * Seconds of simulated drift per real second. Real wind drift is invisible on a map
 * (5 m/s is a fraction of a pixel per frame), so the simulation is sped up until a
 * 1 m/s flow crosses `pixelsPerSecondPerMetreSecond` screen pixels per second — and
 * that, not the zoom level, stays constant: zooming in slows the simulation to match.
 */
export function simulationTimeScale(
  zoom: number,
  latitude: number,
  pixelsPerSecondPerMetreSecond: number,
): number {
  return pixelsPerSecondPerMetreSecond / pixelsPerMetre(zoom, latitude)
}

export type AdvanceFrameOptions = {
  pixelsPerSecondPerMetreSecond: number
  lifeSeconds?: number
  trailSeconds?: number
  /** Trail length limits in pixels, for a layer that wants its own look. */
  minTrailPixels?: number
  maxTrailPixels?: number
  random?: () => number
}

/**
 * How many particles a screen of this size gets: its pixels times the multiplier, so the
 * density a paddler sees does not depend on how big the day's forecast area is.
 */
export function particleCountFor(
  size: { width: number; height: number },
  particleMultiplier: number,
): number {
  return Math.round(size.width * size.height * particleMultiplier)
}

// How finely the part of the disc on screen is sampled to measure its area: 48 x 48 points
// is within about a percent, and this runs once per settled view, not per frame.
const AREA_SAMPLES_PER_AXIS = 48

/**
 * How many screen pixels the forecast disc covers: its own area if it is wholly on screen,
 * the whole screen if it is bigger, the overlap if it hangs over an edge, 0 if it is elsewhere.
 */
export function forecastAreaPixels(
  view: MapViewState,
  size: { width: number; height: number },
  disc: { center: [number, number]; radiusKm: number },
): number {
  const ring = discOnScreen(view, size, disc.center, disc.radiusKm)
  const left = Math.max(0, ring.x - ring.radius)
  const right = Math.min(size.width, ring.x + ring.radius)
  const top = Math.max(0, ring.y - ring.radius)
  const bottom = Math.min(size.height, ring.y + ring.radius)
  if (right <= left || bottom <= top) return 0

  const cellWidth = (right - left) / AREA_SAMPLES_PER_AXIS
  const cellHeight = (bottom - top) / AREA_SAMPLES_PER_AXIS
  let inside = 0
  for (let row = 0; row < AREA_SAMPLES_PER_AXIS; row++) {
    const y = top + (row + 0.5) * cellHeight
    for (let column = 0; column < AREA_SAMPLES_PER_AXIS; column++) {
      const x = left + (column + 0.5) * cellWidth
      if (Math.hypot(x - ring.x, y - ring.y) <= ring.radius) inside++
    }
  }
  return inside * cellWidth * cellHeight
}

/**
 * How many particles the forecast disc gets on this view: the multiplier times the part of
 * the screen the disc covers, so the density a paddler sees stays the same as the
 * disc grows and shrinks on screen, instead of blobbing when it is far out.
 */
export function particleCountForForecast(
  view: MapViewState,
  size: { width: number; height: number },
  disc: { center: [number, number]; radiusKm: number },
  particleMultiplier: number,
): number {
  return Math.round(forecastAreaPixels(view, size, disc) * particleMultiplier)
}

/** Seeds particles over the ground the screen is showing, not over the whole field. */
export function seedParticles(
  field: VelocityField,
  view: MapViewState,
  size: { width: number; height: number },
  count: number,
  random: () => number = Math.random,
): Particle[] {
  return createParticles(field, count, random, visibleBounds(view, size, AREA_PADDING_PX))
}

function isOnScreen(point: ScreenPoint, size: { width: number; height: number }): boolean {
  return (
    point.x >= -OFFSCREEN_MARGIN_PX &&
    point.x <= size.width + OFFSCREEN_MARGIN_PX &&
    point.y >= -OFFSCREEN_MARGIN_PX &&
    point.y <= size.height + OFFSCREEN_MARGIN_PX
  )
}

/**
 * Moves every particle forward by `realDtSeconds` and returns the streak each one drew
 * this frame, in screen pixels. A particle that respawned this frame, or is off the
 * screen, contributes no streak: a respawn is a jump, not a movement.
 */
export function advanceFrame(
  particles: Particle[],
  field: VelocityField,
  view: MapViewState,
  size: { width: number; height: number },
  realDtSeconds: number,
  options: AdvanceFrameOptions,
): Segment[] {
  const scale = simulationTimeScale(
    view.zoom,
    view.center[1],
    options.pixelsPerSecondPerMetreSecond,
  )
  const before = particles.map((particle) => ({
    age: particle.age,
    ...projectPoint(view, size, particle),
  }))

  stepParticles(particles, field, realDtSeconds * scale, {
    maxAgeSeconds: (options.lifeSeconds ?? DEFAULT_LIFE_SECONDS) * scale,
    random: options.random,
    // Keeps the whole population on the screen: one that drifts off its edge respawns on it.
    area: visibleBounds(view, size, AREA_PADDING_PX),
  })

  const trailSeconds = options.trailSeconds ?? DEFAULT_TRAIL_SECONDS
  const segments: Segment[] = []
  for (let i = 0; i < particles.length; i++) {
    const particle = particles[i]
    // stepParticles resets a respawned particle's age to 0, so the age going down is the tell.
    if (particle.age < before[i].age) continue

    const head = projectPoint(view, size, particle)
    const dx = head.x - before[i].x
    const dy = head.y - before[i].y
    const travelled = Math.hypot(dx, dy)
    // Not moving: there is no direction to trail behind it.
    if (travelled === 0 || realDtSeconds <= 0) continue

    const directionX = dx / travelled
    const directionY = dy / travelled

    // The trail is `trailSeconds` of the particle's own on-screen speed, laid out behind it.
    const trailLength = Math.min(
      Math.max((travelled / realDtSeconds) * trailSeconds, options.minTrailPixels ?? MIN_TRAIL_PX),
      options.maxTrailPixels ?? MAX_TRAIL_PX,
    )
    const tail = { x: head.x - directionX * trailLength, y: head.y - directionY * trailLength }
    if (!isOnScreen(tail, size) && !isOnScreen(head, size)) continue
    // Screen speed back to flow speed, which the trail's clamped length no longer says.
    segments.push([tail, head, travelled / realDtSeconds / options.pixelsPerSecondPerMetreSecond])
  }
  return segments
}

// The look of the wind, the same on web and mobile.
export const COMET_HEAD_WIDTH = 4.5
// Longer than a plain streak, so the tail still reads behind the head in a light wind.
export const COMET_TAIL_SECONDS = 0.7
export const COMET_MIN_TAIL_PX = 10
export const WIND_OPACITY = 0.85
export const WIND_FADE_IN_MS = 300
/** Visual drift speed: a 1 m/s flow crosses this many screen pixels per second. */
export const WIND_PIXELS_PER_SECOND_PER_METRE_SECOND = 8
/** A long frame (a stall, a hidden app or tab) must not fling every particle across the map. */
export const MAX_FRAME_SECONDS = 0.05

/**
 * The pieces of a comet's tail, from the tip to the head. Each is drawn wider and stronger than
 * the one behind it, so the tail thins and fades away. Both are fractions of the head's.
 */
export const COMET_TAIL_STEPS = [
  { width: 0.35, opacity: 0.35 },
  { width: 0.6, opacity: 0.6 },
  { width: 0.85, opacity: 0.85 },
]

/**
 * The shapes that make each streak a comet: a head where the particle is, and its tail cut into
 * one piece per step of COMET_TAIL_STEPS. `tails` holds, for each step, two points (a line) per
 * comet, so that a whole step is drawn in one go.
 */
export function cometShapes(segments: Segment[]): { tails: ScreenPoint[][]; heads: ScreenPoint[] } {
  const tails: ScreenPoint[][] = COMET_TAIL_STEPS.map(() => [])
  const heads: ScreenPoint[] = []
  for (const [tip, head] of segments) {
    const along = (fraction: number) => ({
      x: tip.x + (head.x - tip.x) * fraction,
      y: tip.y + (head.y - tip.y) * fraction,
    })
    tails.forEach((step, index) => {
      step.push(along(index / tails.length), along((index + 1) / tails.length))
    })
    heads.push(head)
  }
  return { tails, heads }
}

function projectPoint(
  view: MapViewState,
  size: { width: number; height: number },
  particle: Particle,
): ScreenPoint {
  const [x, y] = projectLngLat(view, size, particle.longitude, particle.latitude)
  return { x, y }
}
