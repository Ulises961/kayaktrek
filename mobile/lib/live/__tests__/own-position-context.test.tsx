import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { useIsFocused } from "expo-router"
import { Text } from "react-native"

import { currentFix, prepareLocation } from "../locate"
import { OwnPositionProvider, useLocateMe, useOwnPositionValue } from "../own-position-context"
import { useOwnPosition } from "../use-own-position"

jest.mock("expo-router", () => ({ useIsFocused: jest.fn() }))
jest.mock("../use-own-position", () => ({ useOwnPosition: jest.fn() }))
jest.mock("../locate", () => ({ prepareLocation: jest.fn(), currentFix: jest.fn() }))

function Reader({ name }: { name: string }) {
  const position = useOwnPositionValue()
  return <Text testID={name}>{position ? `${position.latitude},${position.longitude}` : "none"}</Text>
}

function Locator({ onResult }: { onResult: (result: unknown) => void }) {
  const locate = useLocateMe()
  return (
    <Text testID="locate" onPress={() => void locate().then(onResult, onResult)}>
      locate
    </Text>
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(prepareLocation).mockResolvedValue(undefined)
  jest.mocked(currentFix).mockResolvedValue({ latitude: 44, longitude: 14, accuracyM: 3 })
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
    expect(useOwnPosition).toHaveBeenLastCalledWith(true, { precise: false, attempt: 0 })

    jest.mocked(useIsFocused).mockReturnValue(false)
    await render(
      <OwnPositionProvider wanted>
        <Reader name="map" />
      </OwnPositionProvider>,
    )
    expect(useOwnPosition).toHaveBeenLastCalledWith(false, { precise: false, attempt: 0 })

    jest.mocked(useIsFocused).mockReturnValue(true)
    await render(
      <OwnPositionProvider wanted={false}>
        <Reader name="map" />
      </OwnPositionProvider>,
    )
    expect(useOwnPosition).toHaveBeenLastCalledWith(false, { precise: false, attempt: 0 })
  })

  it("reads as no position outside a provider, as the map does in a test", async () => {
    await render(<Reader name="alone" />)

    expect(screen.getByTestId("alone")).toHaveTextContent("none")
  })

  // The marker is otherwise only for a trip under way; asking to be located is a reason of its own.
  it("starts watching with the GPS once the paddler asks to be located, and returns the fix", async () => {
    const onResult = jest.fn()
    await render(
      <OwnPositionProvider wanted={false}>
        <Locator onResult={onResult} />
      </OwnPositionProvider>,
    )

    await act(async () => fireEvent.press(screen.getByTestId("locate")))

    expect(prepareLocation).toHaveBeenCalledTimes(1)
    expect(useOwnPosition).toHaveBeenLastCalledWith(true, { precise: true, attempt: 0 })
    expect(onResult).toHaveBeenCalledWith({ latitude: 44, longitude: 14, accuracyM: 3 })
  })

  it("restarts a watch that has given nothing when asked again", async () => {
    jest.mocked(useOwnPosition).mockReturnValue(null)
    await render(
      <OwnPositionProvider wanted>
        <Locator onResult={jest.fn()} />
      </OwnPositionProvider>,
    )

    await act(async () => fireEvent.press(screen.getByTestId("locate")))
    await act(async () => fireEvent.press(screen.getByTestId("locate")))

    expect(useOwnPosition).toHaveBeenLastCalledWith(true, { precise: true, attempt: 1 })
  })

  it("watches nothing more, and passes the reason on, when location cannot be had", async () => {
    jest.mocked(prepareLocation).mockRejectedValue(new Error("Location is switched off"))
    const onResult = jest.fn()
    await render(
      <OwnPositionProvider wanted={false}>
        <Locator onResult={onResult} />
      </OwnPositionProvider>,
    )

    await act(async () => fireEvent.press(screen.getByTestId("locate")))

    expect(useOwnPosition).toHaveBeenLastCalledWith(false, { precise: false, attempt: 0 })
    expect(onResult).toHaveBeenCalledWith(new Error("Location is switched off"))
  })
})
