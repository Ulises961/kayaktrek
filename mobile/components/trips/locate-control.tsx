import type { CameraRef } from "@maplibre/maplibre-react-native"
import { LocateFixedIcon } from "lucide-react-native"
import { useState, type RefObject } from "react"
import { ActivityIndicator, Alert, Pressable } from "react-native"

import { palette } from "@shared/tokens"

import { useLocateMe } from "../../lib/live/own-position-context"

// Close enough to tell which side of a headland the phone is on.
const LOCATE_ZOOM = 13
// The zoom control's own height plus a gap, so this sits on top of it.
const ABOVE_ZOOM = 92

// "Where am I": the one control that may open the phone's location dialog after launch.
export function LocateControl({
  cameraRef,
  zoom,
  bottomInset,
}: {
  cameraRef: RefObject<CameraRef | null>
  zoom: number
  /** The same inset the zoom control gets. */
  bottomInset: number
}) {
  const locate = useLocateMe()
  const [busy, setBusy] = useState(false)

  async function press() {
    setBusy(true)
    try {
      const fix = await locate()
      if (!fix) {
        Alert.alert("No position yet", "The phone has no fix. It will show on the map once it has one.")
        return
      }
      cameraRef.current?.easeTo({
        center: [fix.longitude, fix.latitude],
        zoom: Math.max(zoom, LOCATE_ZOOM),
        duration: 500,
      })
    } catch (error) {
      Alert.alert("Can't locate you", error instanceof Error ? error.message : "Please try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Pressable
      onPress={() => void press()}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel="Show my position"
      accessibilityState={{ busy }}
      testID="locate-me"
      className="absolute left-4 h-10 w-10 items-center justify-center rounded-md border border-border bg-card"
      style={{ bottom: bottomInset + ABOVE_ZOOM, elevation: 2, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 3 }}
    >
      {busy ? <ActivityIndicator size="small" /> : <LocateFixedIcon size={18} color={palette.ocean700} />}
    </Pressable>
  )
}
