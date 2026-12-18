import * as IntentLauncher from "expo-intent-launcher"
import { Linking } from "react-native"

/** Opens the phone's own location switch, so the paddler can turn it on and come back. */
export async function openLocationSettings(): Promise<void> {
  try {
    await IntentLauncher.startActivityAsync(IntentLauncher.ActivityAction.LOCATION_SOURCE_SETTINGS)
  } catch {
    // A phone without that screen still has the app's own.
    await Linking.openSettings()
  }
}
