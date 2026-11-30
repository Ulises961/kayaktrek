import { fireEvent, render } from "@testing-library/react-native"
import type { ReactNode } from "react"
import { Alert, Text } from "react-native"

import { DIFFICULTY_LABELS } from "@shared/dtos/difficulty"
import { TRIP_STATE } from "@shared/dtos/trip"
import { formatDateRange, tripDayLabel } from "@shared/trips/format"

import { MUTATION_ENTITY, MUTATION_OPERATION, MUTATION_STATUS, enqueueMutation } from "../../../lib/db/mutation-queue"
import { QueuedChangesContext, type QueuedChanges } from "../../../lib/network/queued-changes"
import type { TripHeaderView } from "../../../lib/trips/use-trip-header"
import { TripHeader } from "../trip-header"

jest.mock("../../../lib/db/mutation-queue", () => ({
  ...jest.requireActual("../../../lib/db/mutation-queue"),
  enqueueMutation: jest.fn(),
}))
jest.mock("../../../lib/db/push-pending", () => ({ requestPush: jest.fn() }))
const mockEnqueue = enqueueMutation as jest.Mock

const TODAY = "2026-06-12"

const PLANNED: TripHeaderView = {
  destination: "Costa Brava",
  state: TRIP_STATE.BUILDING,
  dateFrom: "2026-06-10",
  dateTo: "2026-06-16",
  difficulty: "moderate",
  description: null,
  isPaused: false,
  pausedAt: null,
}

const UNDER_WAY: TripHeaderView = { ...PLANNED, state: TRIP_STATE.HAPPENING }
const PAUSED: TripHeaderView = { ...UNDER_WAY, isPaused: true, pausedAt: "2026-06-11T09:00:00Z" }

function queuedPause(tripId: string): QueuedChanges["pending"][number] {
  return {
    mutationId: `pause-${tripId}`,
    entityType: MUTATION_ENTITY.TRIP,
    operation: MUTATION_OPERATION.UPDATE,
    entityId: tripId,
    payload: { action: "pause" },
    deviceTimestamp: "2026-06-12T08:00:00Z",
    status: MUTATION_STATUS.PENDING,
    reason: null,
  }
}

function withQueue(pending: QueuedChanges["pending"] = []) {
  const value: QueuedChanges = { pending, rejected: [], dismiss: jest.fn(), discardAll: jest.fn() }
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueuedChangesContext.Provider value={value}>{children}</QueuedChangesContext.Provider>
  }
  return Wrapper
}

function renderHeader(
  props: Partial<React.ComponentProps<typeof TripHeader>> = {},
  pending: QueuedChanges["pending"] = [],
) {
  return render(
    <TripHeader
      tripId="trip-1"
      trip={PLANNED}
      today={TODAY}
      compact={false}
      isLeader={false}
      onBack={jest.fn()}
      {...props}
    />,
    { wrapper: withQueue(pending) },
  )
}

function confirm(text: string) {
  const buttons = (Alert.alert as unknown as jest.Mock).mock.calls.at(-1)?.[2] as {
    text: string
    onPress?: () => Promise<void>
  }[]
  return buttons.find((button) => button.text === text)?.onPress?.()
}

beforeEach(() => {
  jest.clearAllMocks()
  mockEnqueue.mockResolvedValue("m-1")
  jest.spyOn(Alert, "alert").mockImplementation(() => {})
})

describe("TripHeader", () => {
  it("shows who the trip is and where it stands: title, state and difficulty", async () => {
    const { getByText } = await renderHeader()

    expect(getByText("Costa Brava")).toBeTruthy()
    expect(getByText(DIFFICULTY_LABELS.moderate)).toBeTruthy()
  })

  // Dates and the day count are the Details tab's now, which leaves the header its room.
  it("leaves the dates to the Details tab", async () => {
    const { queryByText } = await renderHeader()

    expect(queryByText(formatDateRange(PLANNED.dateFrom, PLANNED.dateTo))).toBeNull()
    expect(queryByText(/\(\d+ days\)/)).toBeNull()
  })

  it("says which day a trip under way is on", async () => {
    const { getByText } = await renderHeader({ trip: UNDER_WAY })

    expect(getByText(tripDayLabel(UNDER_WAY, TODAY) as string)).toBeTruthy()
  })

  it("has no ••• button: the trip's actions are a tab, not a menu", async () => {
    const { queryByTestId } = await renderHeader({ isLeader: true })

    expect(queryByTestId("trip-actions")).toBeNull()
  })

  it("collapses to the title row on a tab that wants the room (the itinerary map)", async () => {
    const { getByText, queryByText } = await renderHeader({ trip: UNDER_WAY, compact: true })

    expect(getByText("Costa Brava")).toBeTruthy()
    expect(queryByText(DIFFICULTY_LABELS.moderate)).toBeNull()
    expect(queryByText(tripDayLabel(UNDER_WAY, TODAY) as string)).toBeNull()
  })

  it("leaves difficulty out when the cache has none, as it does offline", async () => {
    const { queryByText } = await renderHeader({ trip: { ...PLANNED, difficulty: null } })

    expect(queryByText(DIFFICULTY_LABELS.moderate)).toBeNull()
  })

  it("goes back to the trip list from the back button", async () => {
    const onBack = jest.fn()
    const { getByTestId } = await renderHeader({ onBack })

    await fireEvent.press(getByTestId("trip-back"))

    expect(onBack).toHaveBeenCalledTimes(1)
  })

  it("shows what the open tab wants beside the title, such as the itinerary's Edit button", async () => {
    const { getByTestId } = await renderHeader({ trailing: <Text testID="from-tab">Edit</Text> })

    expect(getByTestId("from-tab")).toBeTruthy()
  })

  // The shore contact's missed-checkpoint alert runs off what the server knows. A pause that
  // is still only on this phone must be visible without opening anything.
  it("says on every tab that a change is recorded here but not sent yet", async () => {
    const { getByTestId, getByText } = await renderHeader({ trip: UNDER_WAY, compact: true }, [
      queuedPause("trip-1"),
    ])

    expect(getByTestId("trip-unsent-banner")).toBeTruthy()
    expect(getByText(/not sent yet/i)).toBeTruthy()
  })

  it("shows no unsent banner when everything has been sent", async () => {
    const { queryByTestId } = await renderHeader()

    expect(queryByTestId("trip-unsent-banner")).toBeNull()
  })

  it("ignores queued changes that belong to another trip", async () => {
    const { queryByTestId } = await renderHeader({}, [queuedPause("trip-other")])

    expect(queryByTestId("trip-unsent-banner")).toBeNull()
  })

  // Paused is the one state where the paddler must be able to act at once, from any tab.
  describe("the paused banner", () => {
    it("says the trip is paused, and on which day, on every tab", async () => {
      const { getByTestId, getByText } = await renderHeader({ trip: PAUSED, compact: true })

      expect(getByTestId("trip-paused-banner")).toBeTruthy()
      expect(getByText(tripDayLabel(PAUSED, TODAY) as string)).toBeTruthy()
    })

    it("offers the leader Resume and Abort, each behind its confirmation", async () => {
      const { getByTestId } = await renderHeader({ trip: PAUSED, isLeader: true })

      await fireEvent.press(getByTestId("trip-resume"))
      await confirm("Resume")

      expect(Alert.alert).toHaveBeenCalledWith("Resume the trip?", expect.any(String), expect.any(Array))
      expect(mockEnqueue).toHaveBeenCalledWith(
        expect.objectContaining({ entityId: "trip-1", payload: { action: "resume" } }),
      )

      await fireEvent.press(getByTestId("trip-abort"))
      expect(Alert.alert).toHaveBeenLastCalledWith("Abort the trip?", expect.any(String), expect.any(Array))
      expect(mockEnqueue).toHaveBeenCalledTimes(1)
    })

    it("tells crew the trip is paused but gives them no buttons", async () => {
      const { getByTestId, queryByTestId } = await renderHeader({ trip: PAUSED, isLeader: false })

      expect(getByTestId("trip-paused-banner")).toBeTruthy()
      expect(queryByTestId("trip-resume")).toBeNull()
      expect(queryByTestId("trip-abort")).toBeNull()
    })

    it("does not repeat the day label above it", async () => {
      const { getAllByText } = await renderHeader({ trip: PAUSED })

      expect(getAllByText(tripDayLabel(PAUSED, TODAY) as string)).toHaveLength(1)
    })

    it("shows a pause queued on this phone as paused already, before the server has it", async () => {
      const { getByTestId, getByText } = await renderHeader({ trip: UNDER_WAY, isLeader: true }, [
        queuedPause("trip-1"),
      ])

      expect(getByTestId("trip-paused-banner")).toBeTruthy()
      expect(getByText("Trip paused")).toBeTruthy()
      expect(getByTestId("trip-resume")).toBeTruthy()
    })

    it("is absent on a trip that is not paused", async () => {
      const { queryByTestId } = await renderHeader({ trip: UNDER_WAY, isLeader: true })

      expect(queryByTestId("trip-paused-banner")).toBeNull()
    })

    it("is absent once the trip is over, even if the last state it knew was paused", async () => {
      const { queryByTestId } = await renderHeader({ trip: { ...PAUSED, state: TRIP_STATE.PAST } })

      expect(queryByTestId("trip-paused-banner")).toBeNull()
    })
  })
})
