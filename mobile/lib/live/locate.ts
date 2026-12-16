import * as Location from "expo-location"

import type { OwnPosition } from "./use-own-position"

// The phone's "turn on location" dialog is opened from one place only: the paddler pressing the
// locate button on the map. Every other reader of the position passes
// `mayShowUserSettingsDialog: false`, so launching the app or opening a screen never asks.

const FIX_TIMEOUT_MS = 15_000
const RECENT_FIX_MS = 60_000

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
