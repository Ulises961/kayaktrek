import { fireEvent, render } from "@testing-library/react-native"

import { DIFFICULTY_LABELS } from "@shared/dtos/difficulty"
import { TRIP_STATE, type TripState } from "@shared/dtos/trip"

import { TripHeaderProvider } from "../../../lib/trips/trip-header-context"
import { useTripHeader, type TripHeaderView } from "../../../lib/trips/use-trip-header"
import { TripTabBar } from "../trip-tab-bar"

jest.mock("../../../lib/trips/use-trip-header", () => ({ useTripHeader: jest.fn() }))
const mockRouterBack = jest.fn()
const mockRouterReplace = jest.fn()
const mockCanGoBack = jest.fn()
jest.mock("expo-router", () => ({
  useRouter: () => ({ back: mockRouterBack, replace: mockRouterReplace, canGoBack: mockCanGoBack }),
}))

const mockUseTripHeader = useTripHeader as jest.Mock

function tripIn(state: TripState): TripHeaderView {
  return {
    destination: "Costa Brava",
    state,
    dateFrom: "2026-06-10",
    dateTo: "2026-06-16",
    difficulty: "moderate",
    description: null,
    isPaused: false,
    pausedAt: null,
  }
}

function loaded(trip: TripHeaderView | null, isLeader = false) {
  mockUseTripHeader.mockReturnValue({
    trip,
    isLeader,
    error: null,
    isOffline: false,
    cachedAt: null,
    reload: jest.fn(),
  })
}

const ROUTES = ["index", "details", "crew", "float-plan", "logistics", "items", "live"].map((name) => ({
  key: `${name}-key`,
  name,
}))

function renderBar(focused: string, navigate = jest.fn()) {
  return render(
    <TripHeaderProvider tripId="trip-1">
      <TripTabBar
        tripId="trip-1"
        state={{ routes: ROUTES, index: ROUTES.findIndex((route) => route.name === focused) }}
        navigation={{ navigate }}
      />
    </TripHeaderProvider>,
  )
}

beforeEach(() => {
  jest.clearAllMocks()
  mockCanGoBack.mockReturnValue(true)
})

describe("TripTabBar", () => {
  it("lists the trip's sections, with Details beside the itinerary", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))

    const { getAllByRole } = await renderBar("index")

    expect(getAllByRole("tab").map((tab) => tab.props.accessibilityLabel)).toEqual([
      "Itinerary",
      "Details",
      "Crew",
      "Float plan",
      "Logistics",
      "Items",
    ])
  })

  it("puts Live first while the trip is under way, then the itinerary and Details", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING))

    const { getAllByRole } = await renderBar("index")

    expect(getAllByRole("tab").slice(0, 3).map((tab) => tab.props.accessibilityLabel)).toEqual([
      "Live",
      "Itinerary",
      "Details",
    ])
  })

  // A tab opened by name has no URL behind it, so nothing fills in the trip's id: the section
  // would read it as undefined and ask the server for /trip/undefined (a 400 on the Mi 8).
  it("carries the trip's id to every section, so each can load its own trip", async () => {
    loaded(tripIn(TRIP_STATE.HAPPENING))
    const navigate = jest.fn()
    const { getAllByRole } = await renderBar("index", navigate)

    for (const tab of getAllByRole("tab")) await fireEvent.press(tab)

    expect(navigate).toHaveBeenCalledTimes(getAllByRole("tab").length)
    for (const call of navigate.mock.calls) expect(call[1]).toEqual({ id: "trip-1" })
  })

  it("moves to Details when its tab is pressed", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))
    const navigate = jest.fn()
    const { getByLabelText } = await renderBar("index", navigate)

    await fireEvent.press(getByLabelText("Details"))

    expect(navigate).toHaveBeenCalledWith("details", { id: "trip-1" })
  })

  it.each([TRIP_STATE.BUILDING, TRIP_STATE.PAST])("has no Live tab on a %s trip", async (state) => {
    loaded(tripIn(state))

    const { queryByLabelText } = await renderBar("index")

    expect(queryByLabelText("Live")).toBeNull()
  })

  it("marks the focused section as selected", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))

    const { getByLabelText } = await renderBar("crew")

    expect(getByLabelText("Crew").props.accessibilityState).toMatchObject({ selected: true })
    expect(getByLabelText("Items").props.accessibilityState).toMatchObject({ selected: false })
  })

  it("moves to a section when its tab is pressed", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))
    const navigate = jest.fn()
    const { getByLabelText } = await renderBar("index", navigate)

    await fireEvent.press(getByLabelText("Logistics"))

    expect(navigate).toHaveBeenCalledWith("logistics", { id: "trip-1" })
  })

  it("shows the whole header on a section that scrolls", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))

    const { getByText } = await renderBar("crew")

    expect(getByText(DIFFICULTY_LABELS.moderate)).toBeTruthy()
  })

  // The itinerary hands the rest of the height to its map (decision 2, M43).
  it("collapses the header to its title row on the itinerary", async () => {
    loaded(tripIn(TRIP_STATE.BUILDING))

    const { getByText, queryByText } = await renderBar("index")

    expect(getByText("Costa Brava")).toBeTruthy()
    expect(queryByText(DIFFICULTY_LABELS.moderate)).toBeNull()
  })

  it("still shows the sections before the trip has loaded", async () => {
    loaded(null)

    const { getByLabelText } = await renderBar("index")

    expect(getByLabelText("Crew")).toBeTruthy()
    expect(getByLabelText("Details")).toBeTruthy()
  })

  it("offers the paused trip's Resume and Abort to its leader on whichever tab is open", async () => {
    loaded({ ...tripIn(TRIP_STATE.HAPPENING), isPaused: true, pausedAt: "2026-06-11T09:00:00Z" }, true)

    const { getByTestId } = await renderBar("crew")

    expect(getByTestId("trip-resume")).toBeTruthy()
    expect(getByTestId("trip-abort")).toBeTruthy()
  })

  it("keeps Resume and Abort from crew", async () => {
    loaded({ ...tripIn(TRIP_STATE.HAPPENING), isPaused: true, pausedAt: "2026-06-11T09:00:00Z" }, false)

    const { getByTestId, queryByTestId } = await renderBar("crew")

    expect(getByTestId("trip-paused-banner")).toBeTruthy()
    expect(queryByTestId("trip-resume")).toBeNull()
  })

  describe("back", () => {
    it("returns to where the trip was opened from", async () => {
      loaded(tripIn(TRIP_STATE.BUILDING))
      const { getByTestId } = await renderBar("crew")

      await fireEvent.press(getByTestId("trip-back"))

      expect(mockRouterBack).toHaveBeenCalledTimes(1)
      expect(mockRouterReplace).not.toHaveBeenCalled()
    })

    it("goes to the trip list when the trip was opened with nothing behind it", async () => {
      mockCanGoBack.mockReturnValue(false)
      loaded(tripIn(TRIP_STATE.BUILDING))
      const { getByTestId } = await renderBar("crew")

      await fireEvent.press(getByTestId("trip-back"))

      expect(mockRouterReplace).toHaveBeenCalledWith("/")
      expect(mockRouterBack).not.toHaveBeenCalled()
    })
  })
})
