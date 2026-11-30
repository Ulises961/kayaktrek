import { render } from "@testing-library/react-native"
import { Text } from "react-native"

import { TRIP_STATE } from "@shared/dtos/trip"

import { TripHeaderProvider, useTripHeaderData } from "../trip-header-context"
import { useTripHeader } from "../use-trip-header"

jest.mock("../use-trip-header", () => ({ useTripHeader: jest.fn() }))
const mockUseTripHeader = useTripHeader as jest.Mock

function Reader({ label }: { label: string }) {
  const { trip } = useTripHeaderData()
  return <Text>{`${label}:${trip?.destination ?? "none"}`}</Text>
}

beforeEach(() => {
  jest.clearAllMocks()
  mockUseTripHeader.mockReturnValue({
    trip: { destination: "Costa Brava", state: TRIP_STATE.BUILDING },
    isLeader: true,
    reload: jest.fn(),
  })
})

// The bar's badge and the Details tab's Start button must read one copy of the trip, or
// starting it from Details would leave the badge saying "Planning" until the next poll.
describe("TripHeaderProvider", () => {
  it("loads the trip once and hands the same data to every reader", async () => {
    const { getByText } = await render(
      <TripHeaderProvider tripId="trip-1">
        <Reader label="bar" />
        <Reader label="details" />
      </TripHeaderProvider>,
    )

    expect(getByText("bar:Costa Brava")).toBeTruthy()
    expect(getByText("details:Costa Brava")).toBeTruthy()
    expect(mockUseTripHeader).toHaveBeenCalledTimes(1)
    expect(mockUseTripHeader).toHaveBeenCalledWith("trip-1")
  })

  it("refuses to be read outside a provider, instead of rendering an empty trip", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined)

    await expect(render(<Reader label="orphan" />)).rejects.toThrow(/TripHeaderProvider/)
  })
})
