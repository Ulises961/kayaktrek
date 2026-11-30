import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { EditTripForm } from "../edit-trip-form"
import type { Trip } from "@/lib/dtos/trip"

const { mockUpdateTrip } = vi.hoisted(() => ({
  mockUpdateTrip: vi.fn(),
}))

vi.mock("@/lib/trips/actions", () => ({
  updateTrip: mockUpdateTrip,
}))

const TRIP: Trip = {
  id: "01952f1a-0000-7000-8000-000000000001",
  destination: "Cinque Terre",
  description: "A coastal paddle",
  dateFrom: "2026-07-01",
  dateTo: "2026-07-05",
  difficulty: "moderate",
}

beforeEach(() => vi.clearAllMocks())

const noop = () => {}

describe("EditTripForm — difficulty field", () => {
  it("pre-fills the difficulty select from the trip", () => {
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={noop} />)
    expect(screen.getByRole("combobox", { name: /difficulty/i })).toHaveValue("moderate")
  })

  it("shows 'Not set' as an option when the trip has no difficulty", () => {
    render(<EditTripForm trip={{ ...TRIP, difficulty: null }} onSuccess={noop} onCancel={noop} />)
    expect(screen.getByRole("combobox", { name: /difficulty/i })).toHaveValue("")
  })

  it("includes difficulty in the update payload on submit", async () => {
    mockUpdateTrip.mockResolvedValue({ success: true })
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={noop} />)
    await userEvent.selectOptions(screen.getByRole("combobox", { name: /difficulty/i }), "expert")
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))
    expect(mockUpdateTrip).toHaveBeenCalledWith(
      TRIP.id,
      expect.objectContaining({ difficulty: "expert" }),
    )
  })
})

// Postponing a trip means moving the start past the old end and choosing the end again. The
// server refuses a start after the stored end, so the form never sends that: it clears the end
// the moment the start passes it and asks for the new one.
describe("EditTripForm — moving the start past the end", () => {
  async function moveStartTo(dayLabel: RegExp) {
    await userEvent.click(screen.getByRole("button", { name: /1 jul 2026/i }))
    await userEvent.click(screen.getByRole("button", { name: dayLabel }))
  }

  it("clears the end date, and shows it as unset", async () => {
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={noop} />)

    await moveStartTo(/July 20th,/)

    expect(screen.queryByRole("button", { name: /5 jul 2026/i })).toBeNull()
    expect(screen.getByRole("button", { name: /pick a date/i })).toBeInTheDocument()
  })

  it("does not save until the new end is chosen, and says why", async () => {
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={noop} />)
    await moveStartTo(/July 20th,/)

    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))

    expect(await screen.findByText("Choose the new end date.")).toBeInTheDocument()
    expect(mockUpdateTrip).not.toHaveBeenCalled()
  })

  it("saves both dates once the end is chosen, and the end cannot precede the start", async () => {
    mockUpdateTrip.mockResolvedValue({ success: true })
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={noop} />)
    await moveStartTo(/July 20th,/)

    await userEvent.click(screen.getByRole("button", { name: /pick a date/i }))
    expect(screen.getByRole("button", { name: /July 19th,/ })).toBeDisabled()
    await userEvent.click(screen.getByRole("button", { name: /July 24th,/ }))
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))

    await vi.waitFor(() =>
      expect(mockUpdateTrip).toHaveBeenCalledWith(
        TRIP.id,
        expect.objectContaining({ dateFrom: "2026-07-20", dateTo: "2026-07-24" }),
      ),
    )
  })

  it("does not ask for an end the trip never had", async () => {
    mockUpdateTrip.mockResolvedValue({ success: true })
    render(<EditTripForm trip={{ ...TRIP, dateTo: null }} onSuccess={noop} onCancel={noop} />)

    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))

    await vi.waitFor(() => expect(mockUpdateTrip).toHaveBeenCalled())
    expect(screen.queryByText("Choose the new end date.")).toBeNull()
  })

  it("keeps the end when the start moves but stays before it", async () => {
    mockUpdateTrip.mockResolvedValue({ success: true })
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={noop} />)

    await moveStartTo(/July 3rd,/)
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))

    await vi.waitFor(() =>
      expect(mockUpdateTrip).toHaveBeenCalledWith(
        TRIP.id,
        expect.objectContaining({ dateFrom: "2026-07-03", dateTo: "2026-07-05" }),
      ),
    )
  })
})

describe("EditTripForm — dialog callbacks", () => {
  it("calls onSuccess after a successful save", async () => {
    mockUpdateTrip.mockResolvedValue({ success: true })
    const onSuccess = vi.fn()
    render(<EditTripForm trip={TRIP} onSuccess={onSuccess} onCancel={noop} />)
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalled())
  })

  it("does not call onSuccess when the save fails", async () => {
    mockUpdateTrip.mockResolvedValue({ success: false, error: "Server error." })
    const onSuccess = vi.fn()
    render(<EditTripForm trip={TRIP} onSuccess={onSuccess} onCancel={noop} />)
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }))
    await screen.findByText("Server error.")
    expect(onSuccess).not.toHaveBeenCalled()
  })

  it("calls onCancel when Cancel is clicked", async () => {
    const onCancel = vi.fn()
    render(<EditTripForm trip={TRIP} onSuccess={noop} onCancel={onCancel} />)
    await userEvent.click(screen.getByRole("button", { name: /cancel/i }))
    expect(onCancel).toHaveBeenCalled()
  })
})
