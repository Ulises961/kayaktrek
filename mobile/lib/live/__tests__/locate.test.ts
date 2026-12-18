import * as Location from "expo-location"

import { currentFix, prepareLocation } from "../locate"

jest.mock("expo-location", () => ({
  Accuracy: { Balanced: 3, High: 4 },
  requestForegroundPermissionsAsync: jest.fn(),
  enableNetworkProviderAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  getLastKnownPositionAsync: jest.fn(),
}))

const location = jest.mocked(Location)
const granted = { status: "granted" } as Location.LocationPermissionResponse
const denied = { status: "denied" } as Location.LocationPermissionResponse
const here = {
  coords: { latitude: 43.1, longitude: 13.2, accuracy: 6 },
  timestamp: 1,
} as Location.LocationObject

beforeEach(() => {
  jest.clearAllMocks()
  location.requestForegroundPermissionsAsync.mockResolvedValue(granted)
  location.enableNetworkProviderAsync.mockResolvedValue(undefined)
  location.hasServicesEnabledAsync.mockResolvedValue(true)
  location.getCurrentPositionAsync.mockResolvedValue(here)
  location.getLastKnownPositionAsync.mockResolvedValue(null)
})

describe("prepareLocation", () => {
  it("asks for the permission and offers to switch location on, every time it is asked for", async () => {
    await prepareLocation()
    await prepareLocation()

    expect(location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(2)
    expect(location.enableNetworkProviderAsync).toHaveBeenCalledTimes(2)
  })

  it("says what to do when the permission is refused, without opening the location dialog", async () => {
    location.requestForegroundPermissionsAsync.mockResolvedValue(denied)

    await expect(prepareLocation()).rejects.toThrow("Allow location for Kayaktrek")
    expect(location.enableNetworkProviderAsync).not.toHaveBeenCalled()
  })

  it("carries on with GPS when the offer is declined but location is on", async () => {
    location.enableNetworkProviderAsync.mockRejectedValue(new Error("declined"))

    await expect(prepareLocation()).resolves.toBeUndefined()
  })

  it("says location is off at once when the offer was declined and it still is", async () => {
    location.enableNetworkProviderAsync.mockRejectedValue(new Error("declined"))
    location.hasServicesEnabledAsync.mockResolvedValue(false)

    await expect(prepareLocation()).rejects.toThrow("Location is switched off")
    expect(location.hasServicesEnabledAsync).toHaveBeenCalledTimes(1)
  })

  // The phone takes a moment to report a switch the paddler has just accepted: asking at once
  // answered "off" and said so, straight after they had switched it on.
  describe("after the offer was accepted", () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    it("waits for the phone to report location on, rather than saying it is off", async () => {
      location.hasServicesEnabledAsync
        .mockResolvedValueOnce(false)
        .mockResolvedValueOnce(false)
        .mockResolvedValue(true)

      const ready = prepareLocation()
      await jest.advanceTimersByTimeAsync(1_000)

      await expect(ready).resolves.toBeUndefined()
    })

    it("says location is off when the phone still reports it off after a few seconds", async () => {
      location.hasServicesEnabledAsync.mockResolvedValue(false)

      const outcome = expect(prepareLocation()).rejects.toThrow("Location is switched off")
      await jest.advanceTimersByTimeAsync(5_000)

      await outcome
    })
  })
})

describe("currentFix", () => {
  it("reads the GPS without opening a second dialog", async () => {
    await expect(currentFix()).resolves.toEqual({ latitude: 43.1, longitude: 13.2, accuracyM: 6 })

    expect(location.getCurrentPositionAsync).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.High,
      mayShowUserSettingsDialog: false,
    })
  })

  it("falls back to a recent fix when no new one can be had", async () => {
    location.getCurrentPositionAsync.mockRejectedValue(new Error("unavailable"))
    location.getLastKnownPositionAsync.mockResolvedValue(here)

    await expect(currentFix()).resolves.toEqual({ latitude: 43.1, longitude: 13.2, accuracyM: 6 })
  })

  it("has no fix to offer when even the recent one cannot be read", async () => {
    location.getCurrentPositionAsync.mockRejectedValue(new Error("no fix"))
    location.getLastKnownPositionAsync.mockRejectedValue(new Error("no provider"))

    await expect(currentFix()).resolves.toBeNull()
  })

  it("gives up after a while instead of spinning for ever indoors", async () => {
    jest.useFakeTimers()
    location.getCurrentPositionAsync.mockReturnValue(new Promise(() => undefined))

    const fix = currentFix()
    await jest.advanceTimersByTimeAsync(15_000)

    await expect(fix).resolves.toBeNull()
    jest.useRealTimers()
  })
})
