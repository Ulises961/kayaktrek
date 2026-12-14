import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native"
import { Alert } from "react-native"

import { TRIP_STATE, TripFieldsSchema, type TripState } from "@shared/dtos/trip"
import { daysBetween, formatDateRange } from "@shared/trips/format"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"
import TripDetailsScreen from "../app/(app)/(drawer)/(trips)/trips/[id]/(tabs)/details"
import { startTrip, updateTrip } from "../lib/trips/actions"
import { TripHeaderProvider } from "../lib/trips/trip-header-context"
import { useTripHeader, type TripHeaderView } from "../lib/trips/use-trip-header"

jest.mock("expo-router", () => ({ useLocalSearchParams: () => ({ id: "trip-1" }) }))
jest.mock("../lib/trips/use-trip-header", () => ({ useTripHeader: jest.fn() }))
jest.mock("../lib/trips/actions", () => ({ startTrip: jest.fn(), updateTrip: jest.fn() }))
jest.mock("../lib/live/actions", () => ({ closeDay: jest.fn() }))
jest.mock("../lib/db/mutation-queue", () => ({
  ...jest.requireActual("../lib/db/mutation-queue"),
  enqueueMutation: jest.fn(),
}))
jest.mock("../lib/db/push-pending", () => ({ requestPush: jest.fn() }))

const mockUseTripHeader = useTripHeader as jest.Mock
const mockStartTrip = startTrip as jest.Mock
const mockUpdateTrip = updateTrip as jest.Mock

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

function loaded(
  trip: TripHeaderView | null,
  { isLeader = false, reload = jest.fn(), isOffline = false } = {},
) {
  mockUseTripHeader.mockReturnValue({
    trip,
    isLeader,
    error: null,
    isOffline,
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

  it("keeps what the leader can do in a zone of the trip's own card", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING), { isLeader: true })

    const { getByTestId } = await renderDetails()

    const zone = within(getByTestId("trip-action-zone"))
    expect(zone.getByText("Trip actions")).toBeTruthy()
    expect(zone.getByTestId("trip-pause")).toBeTruthy()
    expect(zone.getByText("Close day")).toBeTruthy()
  })

  it("puts the actions away while the card is a form, so they are not taken for part of it", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING), { isLeader: true })
    const { getByTestId, queryByTestId } = await renderDetails()

    await fireEvent.press(getByTestId("trip-edit"))

    expect(queryByTestId("trip-action-zone")).toBeNull()
  })

  it("draws no empty zone for crew, nor for a finished trip", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING), { isLeader: false })
    const crew = await renderDetails()
    expect(crew.queryByTestId("trip-action-zone")).toBeNull()
    expect(crew.queryByText("Close day")).toBeNull()
    await crew.unmount()

    loaded(tripIn(TRIP_STATE.PAST), { isLeader: true })
    const past = await renderDetails()
    expect(past.queryByTestId("trip-action-zone")).toBeNull()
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

  describe("editing the trip", () => {
    it("offers the leader of a planned trip, and of one under way, a pencil", async () => {
      for (const state of [TRIP_STATE.BUILDING, TRIP_STATE.HAPPENING]) {
        loaded(tripIn(state), { isLeader: true })
        const { queryByTestId, unmount } = await renderDetails()
        expect(queryByTestId("trip-edit")).toBeTruthy()
        await unmount()
      }
    })

    it("offers it to no one else, nor for a finished trip", async () => {
      loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: false })
      const crew = await renderDetails()
      expect(crew.queryByTestId("trip-edit")).toBeNull()
      await crew.unmount()

      loaded(tripIn(TRIP_STATE.PAST), { isLeader: true })
      const past = await renderDetails()
      expect(past.queryByTestId("trip-edit")).toBeNull()
    })

    it("says so, instead of offering a form that cannot save, when the phone has no connection", async () => {
      loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true, isOffline: true })

      const { queryByTestId, getByText } = await renderDetails()

      expect(queryByTestId("trip-edit")).toBeNull()
      expect(getByText("Editing the trip needs a connection.")).toBeTruthy()
    })

    it("turns the card into a form holding the trip's details", async () => {
      loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })
      const { getByTestId, getByDisplayValue, queryByTestId } = await renderDetails()

      await fireEvent.press(getByTestId("trip-edit"))

      expect(getByDisplayValue("Costa Brava")).toBeTruthy()
      expect(getByDisplayValue("Six days along the cliffs.")).toBeTruthy()
      expect(queryByTestId("trip-edit")).toBeNull()
    })

    it("saves the form, reloads the trip and goes back to the card", async () => {
      const reload = loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })
      mockUpdateTrip.mockResolvedValue({})
      const { getByTestId, getByDisplayValue, queryByTestId } = await renderDetails()
      await fireEvent.press(getByTestId("trip-edit"))

      await fireEvent.changeText(getByDisplayValue("Costa Brava"), "Cap de Creus")
      await fireEvent.press(getByTestId("trip-save"))

      await waitFor(() => expect(reload).toHaveBeenCalledTimes(1))
      expect(mockUpdateTrip).toHaveBeenCalledWith("trip-1", {
        destination: "Cap de Creus",
        description: "Six days along the cliffs.",
        dateFrom: "2026-06-10",
        dateTo: "2026-06-16",
      })
      await waitFor(() => expect(queryByTestId("trip-save")).toBeNull())
      expect(getByTestId("trip-edit")).toBeTruthy()
    })

    it("keeps the form, and says why, when the server refuses", async () => {
      const reload = loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })
      mockUpdateTrip.mockRejectedValue(new Error("date_to must be on or after date_from"))
      const { getByTestId, findByTestId } = await renderDetails()
      await fireEvent.press(getByTestId("trip-edit"))

      await fireEvent.press(getByTestId("trip-save"))

      expect((await findByTestId("trip-error")).props.children).toBe(
        "date_to must be on or after date_from",
      )
      expect(getByTestId("trip-save")).toBeTruthy()
      expect(reload).not.toHaveBeenCalled()
    })

    it("shows the schema's own message when the form is refused before it is sent", async () => {
      loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })
      // What updateTrip throws for an end before the start: TripFieldsSchema parses first.
      mockUpdateTrip.mockImplementation(async () => {
        TripFieldsSchema.parse({ dateFrom: "2026-06-16", dateTo: "2026-06-10" })
      })
      const { getByTestId, findByTestId } = await renderDetails()
      await fireEvent.press(getByTestId("trip-edit"))

      await fireEvent.press(getByTestId("trip-save"))

      expect((await findByTestId("trip-error")).props.children).toBe(
        "End date must be on or after the start date.",
      )
    })

    it("leaves the trip as it was on Cancel", async () => {
      loaded(tripIn(TRIP_STATE.BUILDING), { isLeader: true })
      const { getByTestId, getByDisplayValue, queryByTestId, getByText } = await renderDetails()
      await fireEvent.press(getByTestId("trip-edit"))
      await fireEvent.changeText(getByDisplayValue("Costa Brava"), "Elsewhere")

      await fireEvent.press(getByTestId("trip-cancel"))

      expect(mockUpdateTrip).not.toHaveBeenCalled()
      expect(queryByTestId("trip-save")).toBeNull()
      expect(getByText(formatDateRange("2026-06-10", "2026-06-16"))).toBeTruthy()
    })
  })

  it("shows a loading state until the trip is known, rather than empty controls", async () => {
    loaded(null, { isLeader: true })

    const { getByTestId, queryByTestId } = await renderDetails()

    expect(getByTestId("trip-details-loading")).toBeTruthy()
    expect(queryByTestId("trip-start")).toBeNull()
  })
})
