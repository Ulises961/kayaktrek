import * as Location from "expo-location"

import type { OwnPosition } from "./use-own-position"

// The only two places the phone's "turn on location" dialog is opened from: once when the app is
// launched, and when the paddler presses the locate button. Every other reader of the position
// passes `mayShowUserSettingsDialog: false`, so a screen mounting can never ask again.

const FIX_TIMEOUT_MS = 15_000
const RECENT_FIX_MS = 60_000

let askedThisLaunch = false

/** Forget that the launch ask happened, as a fresh process does. For tests. */
export function forgetLaunchAsk() {
  askedThisLaunch = false
}

/** Offers to switch location on, once per launch, to someone who already lets the app see it. */
export async function askForLocationAtLaunch(): Promise<void> {
  if (askedThisLaunch) return
  askedThisLaunch = true
  try {
    const { status } = await Location.getForegroundPermissionsAsync()
    if (status === "granted") await Location.enableNetworkProviderAsync()
  } catch {
    // Declined or unavailable: the locate button on the map is there for later.
  }
}

/** Gets the phone ready to be located, asking for what is missing. Throws what to do about it. */
export async function prepareLocation(): Promise<void> {
  const { status } = await Location.requestForegroundPermissionsAsync()
  if (status !== "granted") {
    throw new Error("Allow location for Kayaktrek in the phone's settings to see where you are.")
  }
  try {
    await Location.enableNetworkProviderAsync()
  } catch {
    // Declining only refuses the extra accuracy; GPS still answers if location itself is on.
  }
  if (!(await Location.hasServicesEnabledAsync())) {
    throw new Error("Location is switched off on this phone. Switch it on to see where you are.")
  }
}

function toPosition({ coords }: Location.LocationObject): OwnPosition {
  return { latitude: coords.latitude, longitude: coords.longitude, accuracyM: coords.accuracy }
}

/** Where the phone is now, or null when it cannot say in reasonable time. */
export async function currentFix(): Promise<OwnPosition | null> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const fix = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High, mayShowUserSettingsDialog: false }),
      new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), FIX_TIMEOUT_MS))),
    ])
    if (fix) return toPosition(fix)
  } catch {
    // Fall through to what the phone remembers.
  } finally {
    clearTimeout(timer)
  }
  try {
    const last = await Location.getLastKnownPositionAsync({ maxAge: RECENT_FIX_MS })
    return last ? toPosition(last) : null
  } catch {
    return null
  }
}
