import * as Location from "expo-location"
import { useEffect, useState } from "react"

export type OwnPosition = { latitude: number; longitude: number; accuracyM: number | null }

type Reading = OwnPosition | null

// Whether the phone has refused to start the watch since the app opened. Starting it is what makes
// Android offer "turn on device location", and the map starts it on every mount and every return to
// its tab, so without this a "no" was asked again each time. A module-level flag lives exactly as
// long as the process, which is how long the paddler's answer should hold.
let refusedSinceOpen = false

// Starts are taken one at a time. The phone's dialog stays open while a start is waiting on it, and a
// second start made meanwhile (the map mounting again, the screen regaining focus) is a second
// request, so a second dialog. Queued behind the first, it runs after the answer is known and, when
// the answer was no, finds the flag set and does not ask.
let lastStart: Promise<void> = Promise.resolve()

/** Forget the answer, as a fresh process does. Tests use it to start from the app being reopened. */
export function forgetLocationDecision() {
  refusedSinceOpen = false
  lastStart = Promise.resolve()
}

// Where this phone is, from its own fixes, for the "you" marker on the map. A foreground watch that
// lives only while `enabled`; it never asks for the permission (starting a share does, and a map
// must not surprise anyone with a prompt), so without it there is simply no marker. It is a second,
// short-lived location request beside the sharing service, not the service's own fixes. If the phone
// refuses to start it (location switched off and the offer to switch it on declined), it is not
// tried again until the app is reopened.
export function useOwnPosition(enabled: boolean): OwnPosition | null {
  const [position, setPosition] = useState<Reading>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let subscription: Location.LocationSubscription | null = null

    async function watch() {
      try {
        const permission = await Location.getForegroundPermissionsAsync()
        if (cancelled || permission.status !== "granted" || refusedSinceOpen) return
        let started: Location.LocationSubscription
        try {
          started = await Location.watchPositionAsync(
            { accuracy: Location.Accuracy.Balanced, timeInterval: 5_000, distanceInterval: 5 },
            (fix) =>
              setPosition({
                latitude: fix.coords.latitude,
                longitude: fix.coords.longitude,
                accuracyM: fix.coords.accuracy,
              }),
          )
        } catch {
          // Location off and the offer to switch it on declined, or unavailable: no marker, and
          // nothing to tell the paddler from a map. Remembered, so the offer is not repeated.
          refusedSinceOpen = true
          return
        }
        if (cancelled) started.remove()
        else subscription = started
      } catch {
        // The permission could not be read: no marker, and nothing remembered, since nothing
        // was refused.
      }
    }
    lastStart = lastStart.then(watch)

    return () => {
      cancelled = true
      subscription?.remove()
      setPosition(null)
    }
  }, [enabled])

  return enabled ? position : null
}
