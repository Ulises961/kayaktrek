import { act, fireEvent, render, waitFor } from "@testing-library/react-native"
import { Alert } from "react-native"

import { TRIP_STATE, type TripState } from "@shared/dtos/trip"

import { startTrip } from "../../../lib/trips/actions"
import { TripActions } from "../trip-actions"

jest.mock("../../../lib/trips/actions", () => ({ startTrip: jest.fn() }))
jest.mock("../../../lib/db/mutation-queue", () => ({
  ...jest.requireActual("../../../lib/db/mutation-queue"),
  enqueueMutation: jest.fn(),
}))
jest.mock("../../../lib/db/push-pending", () => ({ requestPush: jest.fn() }))

const mockStartTrip = startTrip as jest.Mock

function show(state: TripState, onStarted = jest.fn(), isPaused = false) {
  return render(
    <TripActions tripId="trip-1" status={{ state, isPaused, dateTo: "2026-06-16" }} onStarted={onStarted} />,
  )
}

beforeEach(() => jest.clearAllMocks())

describe("TripActions", () => {
  it("offers to start a planned trip, and reports it once confirmed", async () => {
    mockStartTrip.mockResolvedValue(undefined)
    const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const onStarted = jest.fn()
    const { getByTestId, queryByTestId } = await show(TRIP_STATE.BUILDING, onStarted)
    expect(queryByTestId("trip-pause")).toBeNull()

    await fireEvent.press(getByTestId("trip-start"))
    const buttons = alert.mock.calls.at(-1)?.[2] as { text: string; onPress?: () => void }[]
    await act(async () => buttons.find((button) => button.text === "Start")?.onPress?.())

    await waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1))
    expect(mockStartTrip).toHaveBeenCalledWith("trip-1")
  })

  it("offers pause and finish for a trip under way", async () => {
    const { getByTestId, getByText, queryByTestId } = await show(TRIP_STATE.HAPPENING)

    expect(getByText("Whole trip")).toBeTruthy()
    expect(getByTestId("trip-pause")).toBeTruthy()
    expect(getByTestId("trip-finish")).toBeTruthy()
    expect(queryByTestId("trip-start")).toBeNull()
  })

  it("draws no empty frame for a paused trip, whose actions are in the header", async () => {
    const { queryByTestId } = await show(TRIP_STATE.HAPPENING, jest.fn(), true)

    expect(queryByTestId("trip-action-zone")).toBeNull()
  })

  it("draws nothing for a finished trip", async () => {
    const { queryByTestId } = await show(TRIP_STATE.PAST)

    expect(queryByTestId("trip-action-zone")).toBeNull()
  })
})
