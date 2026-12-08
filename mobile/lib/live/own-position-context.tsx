import { useIsFocused } from "expo-router"
import { createContext, useContext, type ReactNode } from "react"

import { useOwnPosition, type OwnPosition } from "./use-own-position"

const OwnPositionContext = createContext<OwnPosition | null>(null)

// The paddler's own position for the whole trip (M43), asked of the phone in one place, at the
// trip's layout. The itinerary map used to start its own watch on every mount, and starting the
// watch is what makes Android offer "turn on device location": the dialog came once per mount.
// With the single owner here the map and any later screen only read the result, and a trip's
// tabs mounting and remounting no longer reach the phone at all.
//
// `wanted` is whether the trip is under way. A trip left behind by a screen pushed over it is not
// on show, so it does not watch either.
export function OwnPositionProvider({ wanted, children }: { wanted: boolean; children: ReactNode }) {
  const focused = useIsFocused()
  const position = useOwnPosition(wanted && focused)
  return <OwnPositionContext.Provider value={position}>{children}</OwnPositionContext.Provider>
}

/** The phone's own fix for this trip, or null when there is none (not under way, no permission, location off). */
export function useOwnPositionValue(): OwnPosition | null {
  return useContext(OwnPositionContext)
}
