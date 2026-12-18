import * as IntentLauncher from "expo-intent-launcher"
import { Linking } from "react-native"

import { openLocationSettings } from "../open-location-settings"

jest.mock("expo-intent-launcher", () => ({
  ActivityAction: { LOCATION_SOURCE_SETTINGS: "android.settings.LOCATION_SOURCE_SETTINGS" },
  startActivityAsync: jest.fn(),
}))

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Linking, "openSettings").mockResolvedValue()
})

describe("openLocationSettings", () => {
  it("opens the phone's own location switch", async () => {
    await openLocationSettings()

    expect(IntentLauncher.startActivityAsync).toHaveBeenCalledWith(IntentLauncher.ActivityAction.LOCATION_SOURCE_SETTINGS)
    expect(Linking.openSettings).not.toHaveBeenCalled()
  })

  it("opens the app's settings when the phone has no such screen", async () => {
    jest.mocked(IntentLauncher.startActivityAsync).mockRejectedValue(new Error("no activity found"))

    await openLocationSettings()

    expect(Linking.openSettings).toHaveBeenCalledTimes(1)
  })
})
