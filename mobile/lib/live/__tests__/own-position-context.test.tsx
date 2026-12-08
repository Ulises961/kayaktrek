import { render, screen } from "@testing-library/react-native"
import { useIsFocused } from "expo-router"
import { Text } from "react-native"

import { OwnPositionProvider, useOwnPositionValue } from "../own-position-context"
import { useOwnPosition } from "../use-own-position"

jest.mock("expo-router", () => ({ useIsFocused: jest.fn() }))
jest.mock("../use-own-position", () => ({ useOwnPosition: jest.fn() }))

function Reader({ name }: { name: string }) {
  const position = useOwnPositionValue()
  return <Text testID={name}>{position ? `${position.latitude},${position.longitude}` : "none"}</Text>
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useIsFocused).mockReturnValue(true)
  jest.mocked(useOwnPosition).mockReturnValue({ latitude: 43.1, longitude: 13.2, accuracyM: 6 })
})

describe("OwnPositionProvider", () => {
  it("asks the phone once and hands the same position to every reader below it", async () => {
    await render(
      <OwnPositionProvider wanted>
        <Reader name="map" />
        <Reader name="live" />
      </OwnPositionProvider>,
    )

    expect(screen.getByTestId("map")).toHaveTextContent("43.1,13.2")
    expect(screen.getByTestId("live")).toHaveTextContent("43.1,13.2")
    expect(useOwnPosition).toHaveBeenCalledTimes(1)
  })

  it("watches only while the position is wanted and the trip is on show", async () => {
    await render(
      <OwnPositionProvider wanted>
        <Reader name="map" />
      </OwnPositionProvider>,
    )
    expect(useOwnPosition).toHaveBeenLastCalledWith(true)

    jest.mocked(useIsFocused).mockReturnValue(false)
    await render(
      <OwnPositionProvider wanted>
        <Reader name="map" />
      </OwnPositionProvider>,
    )
    expect(useOwnPosition).toHaveBeenLastCalledWith(false)

    jest.mocked(useIsFocused).mockReturnValue(true)
    await render(
      <OwnPositionProvider wanted={false}>
        <Reader name="map" />
      </OwnPositionProvider>,
    )
    expect(useOwnPosition).toHaveBeenLastCalledWith(false)
  })

  it("reads as no position outside a provider, as the map does in a test", async () => {
    await render(<Reader name="alone" />)

    expect(screen.getByTestId("alone")).toHaveTextContent("none")
  })
})
