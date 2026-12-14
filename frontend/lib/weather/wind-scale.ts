// The planner's wind colour scale and the legend that explains it, in one place so the
// comets on the map and the bar under them cannot disagree, on web or on mobile
// (`@shared/weather/wind-scale`). Pure TypeScript with no DOM or Next dependency, so both can
// import it.

// Every stop is high-chroma so it stays legible over light-blue sea tiles.
export const WIND_SPEED_COLORS = [
  "#0d47a1",
  "#0091ea",
  "#00bfa5",
  "#00c853",
  "#aeea00",
  "#ffd600",
  "#ff9100",
  "#ff3d00",
  "#d50000",
] as const

// The top of the window the scale spans, in m/s: this speed and anything above it is the
// last colour. 10 m/s is a fresh-to-strong breeze (Beaufort 5–6), where a kayaker's day
// changes, so the scale spends all its resolution below it.
export const WIND_SPEED_MIN_MS = 0
export const WIND_SPEED_MAX_MS = 10

/**
 * The colour for a wind speed in m/s. Steps to the nearest stop rather than blending, so web and
 * mobile agree on every speed. `colors` is for a layer painted in a scale of its own.
 */
export function windSpeedColor(
  speedMetresPerSecond: number,
  colors: readonly string[] = WIND_SPEED_COLORS,
): string {
  const last = colors.length - 1
  const position =
    (speedMetresPerSecond - WIND_SPEED_MIN_MS) / (WIND_SPEED_MAX_MS - WIND_SPEED_MIN_MS)
  const index = Math.max(0, Math.min(last, Math.round(position * last)))
  return colors[index]
}

/** The three ticks under the legend bar: the bottom, the middle and the top of the window. */
export function windLegendLabels(): [string, string, string] {
  return [
    String(WIND_SPEED_MIN_MS),
    String((WIND_SPEED_MIN_MS + WIND_SPEED_MAX_MS) / 2),
    `${WIND_SPEED_MAX_MS}+ m/s`,
  ]
}

/** The legend bar's fill, left (calm) to right (strong). */
export function windLegendGradient(): string {
  return `linear-gradient(to right, ${WIND_SPEED_COLORS.join(", ")})`
}
