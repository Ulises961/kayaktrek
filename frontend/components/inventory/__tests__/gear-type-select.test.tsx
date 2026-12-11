import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"

const { mockCreateGearType } = vi.hoisted(() => ({ mockCreateGearType: vi.fn() }))

vi.mock("@/lib/inventory/gear-type-actions", () => ({ createGearType: mockCreateGearType }))

import { GearTypeSelect } from "../gear-type-select"
import { GEAR_NATURE, type GearType } from "@/lib/dtos/gear-type"

const GEAR = { id: "01952f1a-0000-7000-8000-0000000000c1", slug: "gear", name: "Gear" }
const CAMPING = { id: "01952f1a-0000-7000-8000-0000000000c2", slug: "camping", name: "Camping" }

const PADDLE: GearType = {
  id: "01952f1a-0000-7000-8000-0000000000e1",
  slug: "paddle",
  name: "Paddle",
  nature: GEAR_NATURE.SHAREABLE,
  category: GEAR,
}
const TENT: GearType = {
  id: "01952f1a-0000-7000-8000-0000000000e2",
  slug: "tent",
  name: "Tent / tarp",
  nature: GEAR_NATURE.SHAREABLE,
  category: CAMPING,
}
const PFD: GearType = {
  id: "01952f1a-0000-7000-8000-0000000000e3",
  slug: "pfd",
  name: "PFD (buoyancy aid)",
  nature: GEAR_NATURE.PERSONAL,
  category: GEAR,
}
const THROW_BAG: GearType = {
  id: "01952f1a-0000-7000-8000-0000000000e4",
  slug: "throw_bag",
  name: "Throw bag",
  nature: GEAR_NATURE.SHAREABLE,
  category: null,
}

interface HarnessProps {
  shareableOnly?: boolean
  onChange?: (id: string) => void
}

// The select is controlled, so the harness holds the value the way its callers do.
function Harness({ shareableOnly, onChange }: HarnessProps) {
  const [value, setValue] = useState("")
  return (
    <GearTypeSelect
      gearTypes={[PADDLE, TENT, PFD]}
      value={value}
      onChange={(id) => {
        setValue(id)
        onChange?.(id)
      }}
      shareableOnly={shareableOnly}
      aria-label="Gear type"
    />
  )
}

function select() {
  return screen.getByRole("combobox", { name: "Gear type" }) as HTMLSelectElement
}

describe("GearTypeSelect", () => {
  beforeEach(() => mockCreateGearType.mockReset())

  it("groups the types under their category, after a no-type choice and before a new-type one", () => {
    render(<Harness />)
    const groups = within(select()).getAllByRole("group")
    expect(groups.map((group) => group.getAttribute("label"))).toEqual(["Camping", "Gear"])
    expect(
      within(groups[1])
        .getAllByRole("option")
        .map((option) => option.textContent),
    ).toEqual(["Paddle", "PFD (buoyancy aid)"])
    const options = within(select()).getAllByRole("option")
    expect(options[0]).toHaveTextContent("No type")
    expect(options[options.length - 1]).toHaveTextContent("New type…")
  })

  it("leaves personal types out when only a shareable one will do", () => {
    render(<Harness shareableOnly />)
    expect(within(select()).queryByRole("option", { name: "PFD (buoyancy aid)" })).toBeNull()
    expect(within(select()).getByRole("option", { name: "Paddle" })).toBeInTheDocument()
  })

  it("hands the chosen type's id to its caller", async () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)
    await userEvent.selectOptions(select(), "Tent / tarp")
    expect(onChange).toHaveBeenCalledWith(TENT.id)
    expect(select().value).toBe(TENT.id)
  })

  it("creates a new type with the nature chosen, then selects it", async () => {
    mockCreateGearType.mockResolvedValue({ success: true, gearType: THROW_BAG })
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await userEvent.selectOptions(select(), "New type…")
    await userEvent.type(screen.getByRole("textbox", { name: "New type name" }), "Throw bag")
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: "Nature" }),
      "Personal — stays on my own kit",
    )
    await userEvent.click(screen.getByRole("button", { name: "Create type" }))

    expect(mockCreateGearType).toHaveBeenCalledWith({
      name: "Throw bag",
      nature: GEAR_NATURE.PERSONAL,
    })
    expect(onChange).toHaveBeenLastCalledWith(THROW_BAG.id)
    expect(select().value).toBe(THROW_BAG.id)
    expect(within(select()).getByRole("option", { name: "Throw bag" })).toBeInTheDocument()
    expect(screen.queryByRole("textbox", { name: "New type name" })).toBeNull()
  })

  it("creates a shareable type without asking when only a shareable one will do", async () => {
    mockCreateGearType.mockResolvedValue({ success: true, gearType: THROW_BAG })
    render(<Harness shareableOnly />)

    await userEvent.selectOptions(select(), "New type…")
    expect(screen.queryByRole("combobox", { name: "Nature" })).toBeNull()
    await userEvent.type(screen.getByRole("textbox", { name: "New type name" }), "Throw bag")
    await userEvent.click(screen.getByRole("button", { name: "Create type" }))

    expect(mockCreateGearType).toHaveBeenCalledWith({
      name: "Throw bag",
      nature: GEAR_NATURE.SHAREABLE,
    })
    expect(select().value).toBe(THROW_BAG.id)
  })

  it("refuses an existing personal type the name turns out to name, when only a shareable one will do", async () => {
    mockCreateGearType.mockResolvedValue({ success: true, gearType: PFD })
    const onChange = vi.fn()
    render(<Harness shareableOnly onChange={onChange} />)

    await userEvent.selectOptions(select(), "New type…")
    await userEvent.type(
      screen.getByRole("textbox", { name: "New type name" }),
      "pfd (buoyancy aid)",
    )
    await userEvent.click(screen.getByRole("button", { name: "Create type" }))

    expect(screen.getByText(/PFD \(buoyancy aid\) is personal gear/)).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole("textbox", { name: "New type name" })).toBeInTheDocument()
  })

  it("shows the server's refusal and keeps the form open", async () => {
    mockCreateGearType.mockResolvedValue({ success: false, error: "A gear type needs a name" })
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    await userEvent.selectOptions(select(), "New type…")
    await userEvent.type(screen.getByRole("textbox", { name: "New type name" }), "!!")
    await userEvent.click(screen.getByRole("button", { name: "Create type" }))

    expect(screen.getByText("A gear type needs a name")).toBeInTheDocument()
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByRole("textbox", { name: "New type name" })).toBeInTheDocument()
  })

  it("closes the new-type form on cancel and keeps the previous choice", async () => {
    render(<Harness />)
    await userEvent.selectOptions(select(), "Paddle")
    await userEvent.selectOptions(select(), "New type…")
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }))

    expect(screen.queryByRole("textbox", { name: "New type name" })).toBeNull()
    expect(select().value).toBe(PADDLE.id)
    expect(mockCreateGearType).not.toHaveBeenCalled()
  })
})
