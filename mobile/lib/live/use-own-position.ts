import * as Location from "expo-location"
import { useEffect, useState } from "react"

export type OwnPosition = { latitude: number; longitude: number; accuracyM: number | null }

type Reading = OwnPosition | null

// Where this phone is, from its own fixes, for the "you" marker on the map. A foreground watch that
// lives only while `enabled`; it never asks for the permission or opens the "turn on location"
// dialog (see locate.ts for who does), so a map never surprises anyone. Started with location off it
// simply delivers once location is switched on. It is a second, short-lived location request beside
// the sharing service, not the service's own fixes.
//
// `precise` uses the GPS rather than the balanced mix of wifi and cell towers, and `attempt` restarts
// a watch that could not start before.
export function useOwnPosition(
  enabled: boolean,
  { precise = false, attempt = 0 }: { precise?: boolean; attempt?: number } = {},
): OwnPosition | null {
  const [position, setPosition] = useState<Reading>(null)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let subscription: Location.LocationSubscription | null = null

    async function watch() {
      try {
        const permission = await Location.getForegroundPermissionsAsync()
        if (cancelled || permission.status !== "granted") return
        const started = await Location.watchPositionAsync(
          {
            accuracy: precise ? Location.Accuracy.High : Location.Accuracy.Balanced,
            timeInterval: 5_000,
            distanceInterval: 5,
            mayShowUserSettingsDialog: false,
          },
          (fix) =>
            setPosition({
              latitude: fix.coords.latitude,
              longitude: fix.coords.longitude,
              accuracyM: fix.coords.accuracy,
            }),
        )
        if (cancelled) started.remove()
        else subscription = started
      } catch {
        // No permission to read, or no provider: no marker, and nothing to tell the paddler from
        // a map. The next visit, or the locate button, tries again.
      }
    }
    void watch()

    return () => {
      cancelled = true
      subscription?.remove()
      setPosition(null)
    }
  }, [enabled, precise, attempt])

  return enabled ? position : null
}
