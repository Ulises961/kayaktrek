import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import React from "react"

vi.mock("leaflet", () => ({
  default: {
    divIcon: vi.fn((opts: Record<string, unknown>) => opts),
  },
}))

vi.mock("react-leaflet", () => ({
  Circle: () => <div data-testid="cell-ring" />,
  Marker: () => <div data-testid="cell-note" />,
  useMapEvents: vi.fn(() => ({ getZoom: () => 8 })),
}))

// Stand-ins for the real layers that report which field they were handed and —
// via a per-mount id — whether the shell kept the same instance alive or tore it
// down and built a fresh one.
let nextInstanceId = 0
function LayerStandIn({ kind, data }: { kind: string; data: { data: number[] }[] }) {
  const [instance] = React.useState(() => ++nextInstanceId)
  return <div data-testid={`${kind}-layer`} data-value={data[0].data[0]} data-instance={instance} />
}
vi.mock("@/components/weather/wind-layer", () => ({
  WindLayer: (props: { data: { data: number[] }[] }) => <LayerStandIn kind="wind" {...props} />,
}))
vi.mock("@/components/weather/swell-layer", () => ({
  SwellLayer: (props: { data: { data: number[] }[] }) => <LayerStandIn kind="swell" {...props} />,
}))

import { ForecastCellShell, type ForecastCellLayer } from "../forecast-cell"
import type { VelocityGridLayer } from "@/lib/types/ui"

function grid(value: number): VelocityGridLayer[] {
  return [
    {
      header: {
        parameterUnit: "m/s",
        parameterCategory: 2,
        parameterNumber: 2,
        parameterNumberName: "eastward_wind",
        la1: 51,
        la2: 50,
        lo1: -5,
        lo2: -4,
        nx: 2,
        ny: 2,
        dx: 0.5,
        dy: 0.5,
      },
      data: [value, value, value, value],
    },
  ]
}

const WIND: ForecastCellLayer = { key: "wind", kind: "wind", grid: grid(1) }
const SWELL: ForecastCellLayer = { key: "swell", kind: "swell", grid: grid(2) }

const CENTER: [number, number] = [50.3, -4.1]

beforeEach(() => {
  nextInstanceId = 0
  vi.clearAllMocks()
})

describe("ForecastCellShell", () => {
  it("draws one ring and one note however many velocity fields it carries", () => {
    render(<ForecastCellShell layers={[WIND, SWELL]} center={CENTER} radiusKm={20} />)
    expect(screen.getAllByTestId("cell-ring")).toHaveLength(1)
    expect(screen.getAllByTestId("cell-note")).toHaveLength(1)
    expect(screen.getByTestId("wind-layer")).toHaveAttribute("data-value", "1")
    expect(screen.getByTestId("swell-layer")).toHaveAttribute("data-value", "2")
  })

  it("keeps each field drawn from its own grid when one is toggled off", () => {
    const { rerender } = render(
      <ForecastCellShell layers={[WIND, SWELL]} center={CENTER} radiusKm={20} />,
    )
    const swellInstance = screen.getByTestId("swell-layer").getAttribute("data-instance")

    // Wind off: the wind field goes, the swell field stays — and stays swell.
    rerender(<ForecastCellShell layers={[SWELL]} center={CENTER} radiusKm={20} />)
    expect(screen.queryByTestId("wind-layer")).not.toBeInTheDocument()
    expect(screen.getByTestId("swell-layer")).toHaveAttribute("data-instance", swellInstance)

    // Wind back on: it returns drawn as wind, and the swell field it
    // sits next to was never rebuilt to make room for it.
    rerender(<ForecastCellShell layers={[WIND, SWELL]} center={CENTER} radiusKm={20} />)
    expect(screen.getByTestId("wind-layer")).toBeInTheDocument()
    expect(screen.getByTestId("swell-layer")).toHaveAttribute("data-instance", swellInstance)
  })
})
