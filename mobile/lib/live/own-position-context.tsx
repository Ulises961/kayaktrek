import { useIsFocused } from "expo-router"
import { createContext, useCallback, useContext, useState, type ReactNode } from "react"

import { currentFix, prepareLocation } from "./locate"
import { useOwnPosition, type OwnPosition } from "./use-own-position"

type LocateMe = () => Promise<OwnPosition | null>

const OwnPositionContext = createContext<OwnPosition | null>(null)
const LocateContext = createContext<LocateMe>(async () => null)

// The paddler's own position for the whole trip (M43), read from the phone in one place, at the
// trip's layout, so a trip's tabs mounting and remounting do not each start a watch.
//
// `wanted` is whether the trip is under way. Pressing the locate button is a reason of its own to
// watch, whatever the trip's state. A trip left behind by a screen pushed over it is not on show,
// so it does not watch either.
export function OwnPositionProvider({ wanted, children }: { wanted: boolean; children: ReactNode }) {
  const focused = useIsFocused()
  const [asked, setAsked] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const position = useOwnPosition((wanted || asked) && focused, { precise: asked, attempt })

  const locate = useCallback<LocateMe>(async () => {
    await prepareLocation()
    // A first ask restarts the watch by turning it precise; a later one that still has no marker
    // needs a new attempt.
    if (asked && position === null) setAttempt((previous) => previous + 1)
    setAsked(true)
    return currentFix()
  }, [asked, position])

  return (
    <LocateContext.Provider value={locate}>
      <OwnPositionContext.Provider value={position}>{children}</OwnPositionContext.Provider>
    </LocateContext.Provider>
  )
}

/** The phone's own fix for this trip, or null when there is none (not wanted, no permission, location off). */
export function useOwnPositionValue(): OwnPosition | null {
  return useContext(OwnPositionContext)
}

/** Asks the phone where it is, on the paddler's request. Throws what to do when it cannot. */
export function useLocateMe(): LocateMe {
  return useContext(LocateContext)
}
