import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native"
import type { ComponentProps } from "react"
import { Alert } from "react-native"

import { enqueueMutation } from "../../../lib/db/mutation-queue"
import { requestPush } from "../../../lib/db/push-pending"
import { CrewMemberCard } from "../crew-member-card"

jest.mock("../../../lib/db/mutation-queue", () => ({
  ...jest.requireActual("../../../lib/db/mutation-queue"),
  enqueueMutation: jest.fn(),
}))
jest.mock("../../../lib/db/push-pending", () => ({ requestPush: jest.fn() }))

const mockEnqueue = enqueueMutation as jest.Mock
const mockPush = requestPush as jest.Mock

type Member = ComponentProps<typeof CrewMemberCard>["member"]

const ON_THE_WATER: Member = {
  id: "m1",
  role: "crew",
  user: { name: "Marta", surname: "Puig" },
  leftAt: null,
  leftNote: null,
  departureUnsent: false,
}
const LEFT = { ...ON_THE_WATER, leftAt: "2026-10-02T09:30:00.000Z", leftNote: "Evacuated" }

function renderCard({
  member = ON_THE_WATER,
  mayRemove = false,
  mayRecordDeparture = false,
  onRemove = jest.fn().mockResolvedValue(undefined),
}: {
  member?: Member
  mayRemove?: boolean
  mayRecordDeparture?: boolean
  onRemove?: () => Promise<void>
} = {}) {
  return render(
    <CrewMemberCard
      tripId="trip-1"
      member={member}
      mayRemove={mayRemove}
      mayRecordDeparture={mayRecordDeparture}
      onRemove={onRemove}
    />,
  )
}

// The buttons of the confirmation Alert the card raised, by what they say.
function answerOf(alertSpy: jest.SpyInstance, text: string) {
  const buttons = alertSpy.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[]
  return buttons.find((button) => button.text === text)
}

beforeEach(() => {
  jest.restoreAllMocks()
  jest.clearAllMocks()
  mockEnqueue.mockResolvedValue("mutation-1")
})

describe("CrewMemberCard — reading", () => {
  it("shows the paddler and their role, with no pencil for someone who may change nothing", async () => {
    const { getByText, queryByTestId } = await renderCard()

    expect(getByText("Marta Puig")).toBeTruthy()
    expect(getByText("Crew")).toBeTruthy()
    expect(queryByTestId("crew-m1-edit")).toBeNull()
  })

  it("shows who left, and says when it hasn't been sent, to everyone", async () => {
    const { getByText, queryByTestId } = await renderCard({ member: { ...LEFT, departureUnsent: true } })

    expect(getByText(/Left the trip/)).toBeTruthy()
    expect(getByText("Evacuated")).toBeTruthy()
    expect(getByText(/not sent yet/)).toBeTruthy()
    expect(queryByTestId("crew-m1-edit")).toBeNull()
  })

  it("keeps every change behind the pencil, never on the card being read", async () => {
    const { getByTestId, queryByText } = await renderCard({ mayRemove: true })

    expect(getByTestId("crew-m1-edit")).toBeTruthy()
    expect(queryByText("Remove from trip")).toBeNull()
  })
})

// While the trip is being planned, the leader can take someone off it.
describe("CrewMemberCard — removing, while the trip is planned", () => {
  it("offers Remove from trip alone: there is no departure to record before the trip starts", async () => {
    const { getByTestId, queryByTestId } = await renderCard({ mayRemove: true })

    await fireEvent.press(getByTestId("crew-m1-edit"))

    const actions = within(getByTestId("crew-m1-actions"))
    expect(actions.getByText("Remove from trip")).toBeTruthy()
    expect(actions.getByText("Done")).toBeTruthy()
    expect(queryByTestId("crew-m1-save")).toBeNull()
    expect(queryByTestId("departure-note-m1")).toBeNull()
  })

  it("asks first, saying what removing does, and removes only once it is confirmed", async () => {
    const onRemove = jest.fn().mockResolvedValue(undefined)
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const { getByTestId } = await renderCard({ mayRemove: true, onRemove })
    await fireEvent.press(getByTestId("crew-m1-edit"))

    await fireEvent.press(getByTestId("crew-m1-delete"))

    expect(alertSpy).toHaveBeenCalledWith(
      "Remove Marta Puig from the trip?",
      expect.stringMatching(/float plan/),
      expect.any(Array),
    )
    expect(onRemove).not.toHaveBeenCalled()
    expect(answerOf(alertSpy, "Remove")?.style).toBe("destructive")
    await act(async () => {
      answerOf(alertSpy, "Remove")?.onPress?.()
    })
    expect(onRemove).toHaveBeenCalledTimes(1)
  })

  it("stays open and says why when the removal is refused", async () => {
    const onRemove = jest.fn().mockRejectedValue(new Error("Only the leader can remove crew."))
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const { getByTestId, findByTestId } = await renderCard({ mayRemove: true, onRemove })
    await fireEvent.press(getByTestId("crew-m1-edit"))
    await fireEvent.press(getByTestId("crew-m1-delete"))

    await act(async () => {
      answerOf(alertSpy, "Remove")?.onPress?.()
    })

    expect((await findByTestId("crew-m1-error")).props.children).toBe("Only the leader can remove crew.")
    expect(getByTestId("crew-m1-delete")).toBeTruthy()
  })
})

// While the trip is under way, the leader records who has left the water, so the float
// plan and shore contact know who is still out there. Nobody is removed from a trip
// under way: they would vanish from the float plan the shore contact is reading.
describe("CrewMemberCard — departures, while the trip is under way", () => {
  it("records a paddler leaving, with a note, and tries to send it", async () => {
    const { getByTestId, queryByTestId } = await renderCard({ mayRecordDeparture: true })
    await fireEvent.press(getByTestId("crew-m1-edit"))

    expect(queryByTestId("crew-m1-delete")).toBeNull()
    expect(within(getByTestId("crew-m1-save")).getByText("Record departure")).toBeTruthy()
    await fireEvent.changeText(getByTestId("departure-note-m1"), "  Wrist injury, taken off at Cala Montjoi ")
    await fireEvent.press(getByTestId("crew-m1-save"))

    await waitFor(() => expect(queryByTestId("crew-m1-save")).toBeNull())
    expect(mockEnqueue).toHaveBeenCalledWith({
      entityType: "crew_departure",
      operation: "create",
      entityId: "m1",
      payload: { tripId: "trip-1", note: "Wrist injury, taken off at Cala Montjoi" },
    })
    expect(mockPush).toHaveBeenCalled()
  })

  it("records it without a note when none is given", async () => {
    const { getByTestId } = await renderCard({ mayRecordDeparture: true })
    await fireEvent.press(getByTestId("crew-m1-edit"))

    await fireEvent.press(getByTestId("crew-m1-save"))

    await waitFor(() =>
      expect(mockEnqueue).toHaveBeenCalledWith(
        expect.objectContaining({ operation: "create", payload: { tripId: "trip-1" } }),
      ),
    )
  })

  it("stays in the form and says why when the departure cannot be queued", async () => {
    mockEnqueue.mockRejectedValue(new Error("The device database is busy."))
    const { getByTestId, findByTestId } = await renderCard({ mayRecordDeparture: true })
    await fireEvent.press(getByTestId("crew-m1-edit"))

    await fireEvent.press(getByTestId("crew-m1-save"))

    expect((await findByTestId("crew-m1-error")).props.children).toBe("The device database is busy.")
    expect(mockPush).not.toHaveBeenCalled()
  })

  it("undoes a departure recorded by mistake", async () => {
    const { getByTestId, queryByTestId } = await renderCard({ member: LEFT, mayRecordDeparture: true })
    await fireEvent.press(getByTestId("crew-m1-edit"))

    expect(queryByTestId("departure-note-m1")).toBeNull()
    expect(within(getByTestId("crew-m1-save")).getByText("Undo departure")).toBeTruthy()
    await fireEvent.press(getByTestId("crew-m1-save"))

    await waitFor(() =>
      expect(mockEnqueue).toHaveBeenCalledWith({
        entityType: "crew_departure",
        operation: "delete",
        entityId: "m1",
        payload: { tripId: "trip-1" },
      }),
    )
    expect(mockPush).toHaveBeenCalled()
  })
})
