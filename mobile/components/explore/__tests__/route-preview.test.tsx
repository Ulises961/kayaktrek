import { fireEvent, render, screen } from "@testing-library/react-native"

import { mapThumbnail } from "../../../lib/map/thumbnail"
import { RoutePreview } from "../route-preview"

const ROUTE: [number, number][] = [
  [40.05, 3.8],
  [40.0, 4.3],
]

const laidOut = (width: number) =>
  fireEvent(screen.getByTestId("route-preview"), "layout", { nativeEvent: { layout: { width } } })

describe("RoutePreview", () => {
  it("draws nothing for a route with no line to draw", async () => {
    await render(<RoutePreview positions={[[40, 4]]} />)

    expect(screen.queryByTestId("route-preview")).toBeNull()
  })

  it("puts the map's tiles behind the route once it knows its width", async () => {
    await render(<RoutePreview positions={ROUTE} />)
    expect(screen.queryAllByTestId("map-tile")).toHaveLength(0)

    await laidOut(300)

    expect(screen.getAllByTestId("map-tile").map((tile) => tile.props.source.uri)).toEqual(
      mapThumbnail(ROUTE, 300, 112).tiles.map((tile) => tile.url),
    )
    expect(screen.getByText("© OpenStreetMap")).toBeTruthy()
  })
})
