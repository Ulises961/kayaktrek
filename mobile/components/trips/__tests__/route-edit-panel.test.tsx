import { act, fireEvent, render, screen, within } from "@testing-library/react-native"
import { useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import {
  createGestureController,
  fireGestureHandler,
  getByGestureTestId,
} from "react-native-gesture-handler/jest-utils"

import type { Day } from "@shared/dtos/day"
import { formatDayDate } from "@shared/utils/date"

import { routeFromDays } from "../../../lib/itinerary/route-draft"
import type { EditableRoute } from "../../../lib/itinerary/route-edits"
import { Text } from "../../ui/text"
import { RouteEditPanel } from "../route-edit-panel"

const mockScrollTo = jest.fn()

// The sheet's scroll view is gorhom's, which needs the whole sheet around it: a plain one here.
jest.mock("@gorhom/bottom-sheet", () => {
  const React = jest.requireActual("react")
  const { ScrollView } = jest.requireActual("react-native")
  return {
    BottomSheetScrollView: ({ ref, ...props }: { ref: React.Ref<unknown> }) => {
      React.useImperativeHandle(ref, () => ({ scrollTo: mockScrollTo }))
      return React.createElement(ScrollView, props)
    },
  }
})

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

type PanelProps = React.ComponentProps<typeof RouteEditPanel>

// The screen keeps which days are closed.
function Panel(props: Omit<PanelProps, "collapsedDays" | "onToggleDay">) {
  const [collapsedDays, setCollapsedDays] = useState<ReadonlySet<string>>(new Set())
  const toggle = (dayId: string) =>
    setCollapsedDays((current) => {
      const next = new Set(current)
      if (!next.delete(dayId)) next.add(dayId)
      return next
    })
  return <RouteEditPanel {...props} collapsedDays={collapsedDays} onToggleDay={toggle} />
}

async function open(props: Partial<PanelProps> = {}) {
  const handlers = {
    onChange: jest.fn<void, [EditableRoute]>(),
    onSelectPoint: jest.fn(),
    onSave: jest.fn(),
    onDiscard: jest.fn(),
    onDone: jest.fn(),
  }
  await render(
    <GestureHandlerRootView>
      <Panel route={ROUTE} day={DAY_1} showStops dirty={false} {...handlers} {...props} />
    </GestureHandlerRootView>,
  )
  return handlers
}

describe("RouteEditPanel", () => {
  beforeEach(() => mockScrollTo.mockClear())

  async function scrollTo(y: number, above = 0) {
    await fireEvent(screen.getByTestId("edit-top"), "layout", { nativeEvent: { layout: { height: above } } })
    await fireEvent.scroll(screen.getByTestId("edit-scroll"), { nativeEvent: { contentOffset: { y } } })
  }

  it("lists every day's points under its own header", async () => {
    await open()

    for (const name of ["Put-in", "Cape", "Camp", "Take-out"]) expect(screen.getByText(name)).toBeTruthy()
    expect(screen.getByLabelText("Collapse day 1")).toBeTruthy()
    expect(screen.getByLabelText("Collapse day 2")).toBeTruthy()
    expect(screen.getAllByText("2 points")).toHaveLength(2)
  })

  it("closes a day's points and opens them again, keeping its header", async () => {
    await open()

    await fireEvent.press(screen.getByLabelText("Collapse day 1"))

    expect(screen.queryByText("Put-in")).toBeNull()
    expect(screen.getByText("Camp")).toBeTruthy()
    expect(screen.getAllByText("2 points")).toHaveLength(2)

    await fireEvent.press(screen.getByLabelText("Expand day 1"))

    expect(screen.getByText("Put-in")).toBeTruthy()
  })

  it("gives the first day no handle, since the route starts it", async () => {
    await open()

    expect(screen.getByLabelText("Move where day 2 starts")).toBeTruthy()
    expect(screen.queryByLabelText("Move where day 1 starts")).toBeNull()
  })

  it.each([
    ["nothing above the list", 120, 0, 0],
    ["content above the list", 220, 100, 100],
  ])("keeps a header closed while floating at the top, with %s", async (_case, scrolled, above, top) => {
    await open()

    await scrollTo(scrolled, above)
    await fireEvent.press(screen.getByLabelText("Collapse day 1"))

    expect(mockScrollTo).toHaveBeenCalledWith({ y: top, animated: false })
  })

  it("leaves the list where it is when the header closed was not floating", async () => {
    await open()

    await fireEvent.press(screen.getByLabelText("Collapse day 1"))
    await fireEvent.press(screen.getByLabelText("Expand day 1"))

    expect(mockScrollTo).not.toHaveBeenCalled()
  })

  // Headers and rows are 48 high: header 1 at 0, Put-in 48, Cape 96, header 2 at 144,
  // Camp 192, Take-out 240. Day 2's handle is taken in the middle of its header.
  async function dragDay2(distance: number) {
    await act(() => {
      fireGestureHandler(getByGestureTestId("day-start-drag-2"), [
        { translationY: 0 },
        { translationY: distance },
        { translationY: distance },
      ])
    })
  }

  const endOfDay1 = (route: EditableRoute) => route.days.find((day) => day.id === "d1")?.endPointId

  it.each([
    ["a point of the day before", -48, "cape"],
    ["a point of its own", 92, "takeout"],
  ])("starts a day on the point its handle is dropped on: %s", async (_case, distance, start) => {
    const { onChange } = await open()

    await dragDay2(distance)

    expect(onChange).toHaveBeenCalledTimes(1)
    expect(endOfDay1(onChange.mock.calls[0][0])).toBe(start)
  })

  it.each([
    ["on the first point, which the day before keeps", -108],
    ["on a header", -144],
    ["where it already starts", 48],
  ])("changes nothing for a handle dropped %s", async (_case, distance) => {
    const { onChange } = await open()

    await dragDay2(distance)

    expect(onChange).not.toHaveBeenCalled()
  })

  it("drops onto the points where a closed day has left them", async () => {
    const { onChange } = await open()

    // With day 1 closed: header 1 at 0, header 2 at 48, Camp 96, Take-out 144.
    await fireEvent.press(screen.getByLabelText("Collapse day 1"))
    await dragDay2(88)

    expect(endOfDay1(onChange.mock.calls[0][0])).toBe("takeout")
  })

  it.each([
    ["nothing above the list", 200, 0],
    ["content above the list", 300, 100],
  ])("takes the handle from where its header floats, with %s", async (_case, scrolled, above) => {
    const { onChange } = await open()

    // Day 2's header has stuck at 200 in the list, 56 below where it started.
    await scrollTo(scrolled, above)
    await dragDay2(36)

    expect(endOfDay1(onChange.mock.calls[0][0])).toBe("takeout")
  })

  it("changes nothing for a handle dropped under the floating header", async () => {
    const { onChange } = await open()

    // Cape is scrolled beneath the header that floats at 96.
    await scrollTo(96)
    await dragDay2(-48)

    expect(onChange).not.toHaveBeenCalled()
  })

  it("marks the point a held handle is over, until it is let go", async () => {
    await open()
    const handle = createGestureController("day-start-drag-2")

    await act(() => {
      handle.begin()
      handle.activate({ translationY: 0 })
      handle.update({ translationY: -48 })
    })
    expect(screen.getByText("Day 2 starts here")).toBeTruthy()

    // Over a header there is no point to start the day on.
    await act(() => handle.update({ translationY: -144 }))
    expect(screen.queryByText("Day 2 starts here")).toBeNull()

    await act(() => handle.update({ translationY: -48 }))
    await act(() => handle.end())
    expect(screen.queryByText("Day 2 starts here")).toBeNull()
  })

  it("changes nothing when the system cancels the drag", async () => {
    const { onChange } = await open()
    const handle = createGestureController("day-start-drag-2")

    await act(() => {
      handle.begin()
      handle.activate({ translationY: 0 })
      handle.update({ translationY: -48 })
      handle.cancel({ translationY: -48 })
    })

    expect(onChange).not.toHaveBeenCalled()
    expect(screen.queryByText("Day 2 starts here")).toBeNull()
  })

  it("changes nothing for a handle dragged past the last point", async () => {
    const { onChange } = await open()

    await dragDay2(400)

    expect(onChange).not.toHaveBeenCalled()
  })

  it("names unnamed points by their kind and says when a day has none", async () => {
    const unnamed = [
      { ...point("a", "", "d1", "b"), name: undefined },
      { ...point("b", "", "d1", null), name: undefined, type: "position" as const },
    ]
    const route = routeFromDays([
      { ...DAY_1, points: unnamed },
      { ...DAY_2, points: [point("camp", "Camp", "d2", null)] },
      { id: "d3", dayNumber: 3, points: [] },
    ])

    await open({ route })

    expect(screen.getByText("Stop")).toBeTruthy()
    expect(screen.getByText("Waypoint")).toBeTruthy()
    expect(screen.getByText("1 point")).toBeTruthy()
    expect(screen.getByText("0 points")).toBeTruthy()
    expect(screen.getByText(/^No points yet/)).toBeTruthy()
  })

  it("says nothing of a date a day has not got and cannot be given", async () => {
    await open({ day: { ...DAY_1, date: null }, showStops: false })

    expect(screen.queryByText("Add date")).toBeNull()
    expect(screen.queryByText(formatDayDate("2026-06-01"))).toBeNull()
  })

  it("leaves the order of the points to the map", async () => {
    await open()

    expect(screen.queryByLabelText(/^Move .* (up|down)$/)).toBeNull()
  })

  it("picks a point to show it on the map", async () => {
    const { onSelectPoint } = await open()

    await fireEvent.press(screen.getByText("Cape"))

    expect(onSelectPoint).toHaveBeenCalledWith("cape")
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

  it("keeps Save and Discard outside the scrolling list, so they stay in reach", async () => {
    await open({ dirty: true })

    const list = within(screen.getByTestId("edit-scroll"))
    expect(list.queryByText("Save")).toBeNull()
    expect(list.queryByText("Discard")).toBeNull()
    expect(screen.getByText("Save")).toBeTruthy()
    expect(screen.getByText("Discard")).toBeTruthy()
  })

  it("keeps Save and Discard while every day is closed", async () => {
    await open({ dirty: true })

    await fireEvent.press(screen.getByLabelText("Collapse day 1"))
    await fireEvent.press(screen.getByLabelText("Collapse day 2"))

    expect(screen.getByText("Save")).toBeTruthy()
    expect(screen.getByText(/Not saved yet/)).toBeTruthy()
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
    await open({ showStops: false })

    expect(screen.getByText(formatDayDate("2026-06-01"))).toBeTruthy()
    expect(screen.queryByLabelText("Change the date of day 1")).toBeNull()
  })

  it("still offers the trip's actions before there is any day", async () => {
    await open({ day: null, showStops: false, tripActions: <Text>trip action</Text> })

    expect(screen.getByText("trip action")).toBeTruthy()
    expect(screen.getByText("Done")).toBeTruthy()
  })
})
