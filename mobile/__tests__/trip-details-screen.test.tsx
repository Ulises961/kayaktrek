import { act, fireEvent, render, waitFor } from "@testing-library/react-native"
import { Alert } from "react-native"

import { TRIP_STATE, type TripState } from "@shared/dtos/trip"
import { daysBetween, formatDateRange } from "@shared/trips/format"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"
import TripDetailsScreen from "../app/(app)/(drawer)/(trips)/trips/[id]/(tabs)/details"
import { startTrip } from "../lib/trips/actions"
import { TripHeaderProvider } from "../lib/trips/trip-header-context"
import { useTripHeader, type TripHeaderView } from "../lib/trips/use-trip-header"

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ id: "trip-1" }) }))
jest.mock("../lib/trips/use-trip-header", () => ({ useTripHeader: jest.fn() }))
jest.mock("../lib/trips/actions", () => ({ startTrip: jest.fn() }))
jest.mock("../lib/db/mutation-queue", () => ({
  ...jest.requireActual("../lib/db/mutation-queue"),
  enqueueMutation: jest.fn(),
}))
jest.mock("../lib/db/push-pending", () => ({ requestPush: jest.fn() }))

const mockUseTripHeader = useTripHeader as jest.Mock
const mockStartTrip = startTrip as jest.Mock

function tripIn(state: TripState, overrides: Partial<TripHeaderView> = {}): TripHeaderView {
  return {
    destination: "Costa Brava",
    state,
    dateFrom: "2026-06-10",
    dateTo: "2026-06-16",
    difficulty: "moderate",
    description: "Six days along the cliffs.",
    isPaused: false,
    pausedAt: null,
    ...overrides,
  }
}

function loaded(trip: TripHeaderView | null, { isLeader = false, reload = jest.fn() } = {}) {
  mockUseTripHeader.mockReturnValue({
    trip,
    isLeader,
    error: null,
    isOffline: false,
    cachedAt: null,
    reload,
  })
  return reload
}

function renderDetails() {
  return render(
    <TripHeaderProvider tripId="trip-1">
      <TripDetailsScreen />
    </TripHeaderProvider>,
    { wrapper: WithCachedSurfaces },
  )
}

beforeEach(() => {
  jest.clearAllMocks()
})

describe("TripDetailsScreen", () => {
  it("shows the trip's dates, how many days they span, and its description", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))

    const { getByText } = await renderDetails()

    expect(getByText(formatDateRange("2026-06-10", "2026-06-16"))).toBeTruthy()
    expect(getByText(`${daysBetween("2026-06-10", "2026-06-16")} days`)).toBeTruthy()
    expect(getByText("Six days along the cliffs.")).toBeTruthy()
  })

  it("leaves out what the cache does not carry offline, instead of showing a blank", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING, { description: null }))

    const { queryByText } = await renderDetails()

    expect(queryByText("Description")).toBeNull()
  })

  it("shows crew the facts but no controls", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING), { isLeader: false })

    const { getByText, queryByTestId } = await renderDetails()

    expect(getByText("Six days along the cliffs.")).toBeTruthy()
    expect(queryByTestId("trip-start")).toBeNull()
    expect(queryByTestId("trip-pause")).toBeNull()
    expect(queryByTestId("trip-finish")).toBeNull()
  })

  it("offers the leader of a planned trip a way to start it", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })

    const { getByTestId, queryByTestId } = await renderDetails()

    expect(getByTestId("trip-start")).toBeTruthy()
    expect(queryByTestId("trip-pause")).toBeNull()
  })

  it("offers the leader of a trip under way pause, finish and an extra day", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING), { isLeader: true })

    const { getByTestId, queryByTestId } = await renderDetails()

    expect(getByTestId("trip-pause")).toBeTruthy()
    expect(getByTestId("trip-finish")).toBeTruthy()
    expect(getByTestId("trip-extend")).toBeTruthy()
    expect(queryByTestId("trip-start")).toBeNull()
  })

  it("offers nothing for a finished trip", async () => {
    loaded(tripIn(TRIP_STATE.PAST), { isLeader: true })

    const { queryByTestId } = await renderDetails()

    expect(queryByTestId("trip-start")).toBeNull()
    expect(queryByTestId("trip-pause")).toBeNull()
  })

  // The bar's badge and the Live tab hang off the same trip, so starting here must reload it.
  it("reloads the trip once it has been started", async () => {
    const reload = loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })
    mockStartTrip.mockResolvedValue(undefined)
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const { getByTestId } = await renderDetails()

    await fireEvent.press(getByTestId("trip-start"))
    const buttons = alertSpy.mock.calls.at(-1)?.[2] as { text: string; onPress?: () => void }[]
    await act(async () => {
      buttons.find((button) => button.text === "Start")?.onPress?.()
    })

    await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
    expect(mockStartTrip).toHaveBeenCalledWith("trip-1")
  })

  it("shows a loading state until the trip is known, rather than empty controls", async () => {
    loaded(null, { isLeader: true })

    const { getByTestId, queryByTestId } = await renderDetails()

    expect(getByTestId("trip-details-loading")).toBeTruthy()
    expect(queryByTestId("trip-start")).toBeNull()
  })
})
