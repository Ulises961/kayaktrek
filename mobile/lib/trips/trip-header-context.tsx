import { createContext, useContext, type ReactNode } from "react"

import { useTripHeader } from "./use-trip-header"

type TripHeaderData = ReturnType<typeof useTripHeader>

const TripHeaderContext = createContext<TripHeaderData | null>(null)

// The trip's header data, loaded once for the whole trip layout (M43). The bar above the tabs
// and the Details tab both read it, so starting the trip from Details moves the bar's badge
// and opens the Live tab at once, instead of each keeping its own copy until the next poll.
export function TripHeaderProvider({ tripId, children }: { tripId: string; children: ReactNode }) {
  const data = useTripHeader(tripId)
  return <TripHeaderContext.Provider value={data}>{children}</TripHeaderContext.Provider>
}

export function useTripHeaderData(): TripHeaderData {
  const data = useContext(TripHeaderContext)
  if (!data) throw new Error("useTripHeaderData must be used inside a TripHeaderProvider")
  return data
}
