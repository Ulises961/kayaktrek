import { act, fireEvent, render, screen } from "@testing-library/react-native"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { fireGestureHandler, getByGestureTestId } from "react-native-gesture-handler/jest-utils"

import type { Day } from "@shared/dtos/day"
import { formatDayDate } from "@shared/utils/date"

import { routeFromDays } from "../../../lib/itinerary/route-draft"
import type { EditableRoute } from "../../../lib/itinerary/route-edits"
import { Text } from "../../ui/text"
import { RouteEditPanel } from "../route-edit-panel"

function point(id: string, name: string, dayId: string, nextId: string | null) {
  return { id, name, dayId, nextId, latitude: 42, longitude: 3, type: "stop" as const }
}

const DAY_1: Day = {
  id: "d1",
  dayNumber: 1,
  date: "2026-06-01",
  points: [point("putin", "Put-in", "d1", "cape"), point("cape", "Cape", "d1", null)],
}
const DAY_2: Day = {
  id: "d2",
  dayNumber: 2,
  date: "2026-06-02",
  points: [point("camp", "Camp", "d2", "takeout"), point("takeout", "Take-out", "d2", null)],
}
const ROUTE = routeFromDays([DAY_1, DAY_2])

async function open(props: Partial<React.ComponentProps<typeof RouteEditPanel>> = {}) {
  const handlers = {
    onChange: jest.fn<void, [EditableRoute]>(),
    onSelectPoint: jest.fn(),
    onSave: jest.fn(),
    onDiscard: jest.fn(),
    onDone: jest.fn(),
  }
  await render(
    <GestureHandlerRootView>
      <RouteEditPanel route={ROUTE} day={DAY_1} showStops dirty={false} {...handlers} {...props} />
    </GestureHandlerRootView>,
  )
  return handlers
}

describe("RouteEditPanel", () => {
  it("lists the chosen day's points, where it ends, and the next day's below", async () => {
    await open()

    expect(screen.getByText("Day 1")).toBeTruthy()
    expect(screen.getByText("Put-in")).toBeTruthy()
    expect(screen.getByText("Cape")).toBeTruthy()
    expect(screen.getByText("Camp")).toBeTruthy()
    expect(screen.getByText("Day 1 ends here")).toBeTruthy()
    expect(screen.getByText("Take-out")).toBeTruthy()
  })

  it("says where a later day sets off from", async () => {
    await open({ day: DAY_2 })

    expect(screen.getByText("Sets off from here")).toBeTruthy()
    expect(screen.queryByText("Day 2 ends here")).toBeNull()
  })

  it("leaves the order of the points to the map", async () => {
    await open()

    expect(screen.queryByLabelText(/^Move /)).toBeNull()
  })

  // Rows are 48 high: the end moves by one point for each row the finger crosses.
  async function drag(translationY: number) {
    await act(() => {
      fireGestureHandler(getByGestureTestId("day-end-drag"), [
        { translationY: 0 },
        { translationY },
        { translationY },
      ])
    })
  }

  const endOfDay1 = (route: EditableRoute) => route.days.find((day) => day.id === "d1")?.endPointId

  it.each([
    ["up a row, ending the day earlier", -48, "cape"],
    ["down a row, ending it later", 48, "takeout"],
    ["past the top, keeping the day a leg", -500, "cape"],
    ["past the bottom, stopping at the next day's last point", 500, "takeout"],
  ])("drags the day's end %s", async (_case, distance, end) => {
    const { onChange } = await open()

    await drag(distance)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(endOfDay1(onChange.mock.calls[0][0])).toBe(end)
  })

  it("changes nothing when the end is dropped where it was", async () => {
    const { onChange } = await open()

    await drag(10)

    expect(onChange).not.toHaveBeenCalled()
  })

  it("picks a point to show it on the map", async () => {
    const { onSelectPoint } = await open()

    await fireEvent.press(screen.getByText("Cape"))

    expect(onSelectPoint).toHaveBeenCalledWith("cape")
  })

  it("says what to do with a day that has no points", async () => {
    await open({ day: { id: "d3", dayNumber: 3, points: [] } })

    expect(screen.getByText(/No points yet/)).toBeTruthy()
  })

  it("offers Save and Discard only once something was rearranged", async () => {
    await open()
    expect(screen.queryByText("Save")).toBeNull()
  })

  it("saves or discards a rearrangement", async () => {
    const { onSave, onDiscard } = await open({ dirty: true })

    await fireEvent.press(screen.getByText("Save"))
    await fireEvent.press(screen.getByText("Discard"))

    expect(onSave).toHaveBeenCalledTimes(1)
    expect(onDiscard).toHaveBeenCalledTimes(1)
    expect(screen.getByText(/before changing points on the map/)).toBeTruthy()
  })

  it("keeps the point list to a trip still being planned, with the actions either way", async () => {
    await open({ showStops: false, dayActions: <Text>day action</Text>, tripActions: <Text>trip action</Text> })

    expect(screen.queryByText("Put-in")).toBeNull()
    expect(screen.getByText("day action")).toBeTruthy()
    expect(screen.getByText("trip action")).toBeTruthy()
  })

  it("changes the day's date and leaves edit mode", async () => {
    const onEditDate = jest.fn()
    const { onDone } = await open({ onEditDate })

    await fireEvent.press(screen.getByLabelText("Change the date of day 1"))
    await fireEvent.press(screen.getByText("Done"))

    expect(onEditDate).toHaveBeenCalledTimes(1)
    expect(onDone).toHaveBeenCalledTimes(1)
  })

  it("offers to add a date to a day that has none", async () => {
    const onEditDate = jest.fn()
    await open({ day: { ...DAY_1, date: null }, onEditDate })

    expect(screen.getByText("Add date")).toBeTruthy()
    await fireEvent.press(screen.getByLabelText("Set the date of day 1"))

    expect(onEditDate).toHaveBeenCalledTimes(1)
  })

  it("shows the date as plain text when it cannot be changed", async () => {
    await open()

    expect(screen.getByText(formatDayDate("2026-06-01"))).toBeTruthy()
    expect(screen.queryByLabelText("Change the date of day 1")).toBeNull()
  })

  it("still offers the trip's actions before there is any day", async () => {
    await open({ day: null, tripActions: <Text>trip action</Text> })

    expect(screen.getByText("trip action")).toBeTruthy()
    expect(screen.getByText("Done")).toBeTruthy()
  })
})
