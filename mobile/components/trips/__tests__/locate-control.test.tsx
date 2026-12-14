import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { Alert } from "react-native"

import { useLocateMe } from "@mobile/lib/live/own-position-context"

import { LocateControl } from "../locate-control"

jest.mock("@mobile/lib/live/own-position-context", () => ({ useLocateMe: jest.fn() }))

const locate = jest.fn()
const easeTo = jest.fn()
const cameraRef = { current: { easeTo } } as never

async function press(zoom = 10) {
  await render(<LocateControl cameraRef={cameraRef} zoom={zoom} bottomInset={100} />)
  await act(async () => fireEvent.press(screen.getByTestId("locate-me")))
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.mocked(useLocateMe).mockReturnValue(locate)
  jest.spyOn(Alert, "alert").mockImplementation(() => {})
})

describe("LocateControl", () => {
  it("moves the map to where the phone is, zoomed in enough to see it", async () => {
    locate.mockResolvedValue({ latitude: 43.1, longitude: 13.2, accuracyM: 6 })

    await press(6)

    expect(easeTo).toHaveBeenCalledWith({ center: [13.2, 43.1], zoom: 13, duration: 500 })
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  it("keeps a closer zoom the paddler already chose", async () => {
    locate.mockResolvedValue({ latitude: 43.1, longitude: 13.2, accuracyM: 6 })

    await press(16)

    expect(easeTo).toHaveBeenCalledWith({ center: [13.2, 43.1], zoom: 16, duration: 500 })
  })

  it("says so, and leaves the map alone, when there is no fix yet", async () => {
    locate.mockResolvedValue(null)

    await press()

    expect(easeTo).not.toHaveBeenCalled()
    expect(Alert.alert).toHaveBeenCalledWith("No position yet", expect.any(String))
  })

  it("shows it is looking until the fix arrives", async () => {
    let answer: (fix: null) => void = () => {}
    locate.mockReturnValue(new Promise((resolve) => (answer = resolve)))

    await press()
    expect(screen.getByTestId("locate-me").props.accessibilityState).toMatchObject({ busy: true })

    await act(async () => answer(null))
    expect(screen.getByTestId("locate-me").props.accessibilityState).toMatchObject({ busy: false })
  })

  it("still says something when the failure has no message", async () => {
    locate.mockRejectedValue("unavailable")

    await press()

    expect(Alert.alert).toHaveBeenCalledWith("Can't locate you", "Please try again.")
  })

  it("shows why the phone cannot be located", async () => {
    locate.mockRejectedValue(new Error("Location is switched off on this phone."))

    await press()

    expect(easeTo).not.toHaveBeenCalled()
    expect(Alert.alert).toHaveBeenCalledWith("Can't locate you", "Location is switched off on this phone.")
  })
})
