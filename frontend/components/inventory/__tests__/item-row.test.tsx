import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const {
  mockSetItemOwned,
  mockDeleteItem,
  mockToggleDefaultPack,
  mockSetItemGearType,
  mockRefresh,
} = vi.hoisted(() => ({
  mockSetItemOwned: vi.fn(),
  mockDeleteItem: vi.fn(),
  mockToggleDefaultPack: vi.fn(),
  mockSetItemGearType: vi.fn(),
  mockRefresh: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

vi.mock("@/lib/inventory/actions", () => ({
  setItemOwned: mockSetItemOwned,
  deleteItem: mockDeleteItem,
  toggleDefaultPack: mockToggleDefaultPack,
  setItemGearType: mockSetItemGearType,
}))

vi.mock("@/lib/inventory/gear-type-actions", () => ({ createGearType: vi.fn() }))

import { ItemRow } from "../item-row"
import type { Item } from "@/lib/dtos/item"
import { GEAR_NATURE, type GearType } from "@/lib/dtos/gear-type"

const PADDLE: GearType = {
  id: "01952f1a-0000-7000-8000-0000000000f1",
  slug: "paddle",
  name: "Paddle",
  nature: GEAR_NATURE.SHAREABLE,
}
const PFD: GearType = {
  id: "01952f1a-0000-7000-8000-0000000000f2",
  slug: "pfd",
  name: "PFD (buoyancy aid)",
  nature: GEAR_NATURE.PERSONAL,
}
const GEAR_TYPES = [PADDLE, PFD]

const CATEGORY = {
  id: "01952f1a-0000-7000-8000-0000000000c1",
  slug: "first_aid",
  name: "First aid",
}

const OWNED: Item = {
  id: "01952f1a-0000-7000-8000-000000000a01",
  name: "Bilge pump",
  status: "owned",
  category: CATEGORY,
}

const SUGGESTED: Item = {
  id: "01952f1a-0000-7000-8000-000000000a02",
  name: "Tent",
  status: "suggested",
  category: CATEGORY,
}

const ALWAYS_PACKED: Item = {
  id: "01952f1a-0000-7000-8000-000000000a03",
  name: "PFD",
  status: "owned",
  category: CATEGORY,
  defaultPack: true,
}

describe("ItemRow", () => {
  beforeEach(() => {
    mockSetItemOwned.mockReset()
    mockDeleteItem.mockReset()
    mockToggleDefaultPack.mockReset()
    mockSetItemGearType.mockReset()
    mockRefresh.mockReset()
    mockSetItemGearType.mockResolvedValue({ success: true })
    mockSetItemOwned.mockResolvedValue({ success: true })
    mockDeleteItem.mockResolvedValue({ success: true })
    mockToggleDefaultPack.mockResolvedValue({ success: true })
  })

  describe("its gear type", () => {
    const camano: Item = { ...OWNED, name: "Werner Camano", gearType: PADDLE }
    const sparePaddle: Item = { ...OWNED, name: "Spare paddle", gearType: PADDLE }

    it("shows nothing about the type when the name already says it", () => {
      render(<ItemRow gearTypes={GEAR_TYPES} item={sparePaddle} />)
      expect(screen.queryByText(PADDLE.name)).not.toBeInTheDocument()
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
      expect(screen.queryByRole("button", { name: /type of Spare paddle/ })).not.toBeInTheDocument()
    })

    it("names the type beside a name that does not say it, with no picker until asked", () => {
      render(<ItemRow gearTypes={GEAR_TYPES} item={camano} />)
      expect(
        screen.getByRole("button", { name: "Change the type of Werner Camano" }),
      ).toHaveTextContent(PADDLE.name)
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    })

    it("opens the picker from the type and saves the one chosen", async () => {
      const user = userEvent.setup()
      render(<ItemRow gearTypes={GEAR_TYPES} item={camano} />)

      await user.click(screen.getByRole("button", { name: "Change the type of Werner Camano" }))
      const picker = screen.getByRole("combobox", {
        name: "Type of Werner Camano",
      }) as HTMLSelectElement
      expect(picker.value).toBe(PADDLE.id)
      await user.selectOptions(picker, "No type")

      expect(mockSetItemGearType).toHaveBeenCalledWith(camano.id, null)
      expect(mockRefresh).toHaveBeenCalled()
      expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
    })

    it("asks an untyped item to be typed, since only typed gear fills a typed requirement", async () => {
      const user = userEvent.setup()
      render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

      await user.click(screen.getByRole("button", { name: "Set the type of Bilge pump" }))
      // Personal types are on offer: the closet holds personal gear too.
      expect(screen.getByRole("option", { name: PFD.name })).toBeInTheDocument()
      await user.selectOptions(
        screen.getByRole("combobox", { name: "Type of Bilge pump" }),
        "Paddle",
      )

      expect(mockSetItemGearType).toHaveBeenCalledWith(OWNED.id, PADDLE.id)
      expect(
        screen.getByRole("button", { name: "Change the type of Bilge pump" }),
      ).toHaveTextContent(PADDLE.name)
    })

    it("closes the picker without saving on Cancel", async () => {
      const user = userEvent.setup()
      render(<ItemRow gearTypes={GEAR_TYPES} item={camano} />)

      await user.click(screen.getByRole("button", { name: "Change the type of Werner Camano" }))
      await user.click(screen.getByRole("button", { name: "Cancel" }))

      expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
      expect(mockSetItemGearType).not.toHaveBeenCalled()
    })

    it("shows the error and puts the type back when the change fails", async () => {
      const user = userEvent.setup()
      mockSetItemGearType.mockResolvedValueOnce({ success: false, error: "Unknown gear type" })
      render(<ItemRow gearTypes={GEAR_TYPES} item={camano} />)

      await user.click(screen.getByRole("button", { name: "Change the type of Werner Camano" }))
      await user.selectOptions(
        screen.getByRole("combobox", { name: "Type of Werner Camano" }),
        PFD.name,
      )

      expect(screen.getByText("Unknown gear type")).toBeInTheDocument()
      expect(
        screen.getByRole("button", { name: "Change the type of Werner Camano" }),
      ).toHaveTextContent(PADDLE.name)
      expect(mockRefresh).not.toHaveBeenCalled()
    })
  })

  it("renders the item name and a checked owned switch for an owned item", () => {
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)
    expect(screen.getByText("Bilge pump")).toBeTruthy()
    const toggle = screen.getByRole("switch")
    expect(toggle.getAttribute("aria-checked")).toBe("true")
  })

  it("shows the owned switch unchecked for a suggested item", () => {
    render(<ItemRow gearTypes={GEAR_TYPES} item={SUGGESTED} />)
    expect(screen.getByRole("switch").getAttribute("aria-checked")).toBe("false")
  })

  it("promotes a suggested item to owned via the switch", async () => {
    const user = userEvent.setup()
    render(<ItemRow gearTypes={GEAR_TYPES} item={SUGGESTED} />)

    await user.click(screen.getByRole("switch"))

    expect(mockSetItemOwned).toHaveBeenCalledWith(SUGGESTED.id, true)
  })

  it("displays an error when setting item owned status fails", async () => {
    const user = userEvent.setup()
    mockSetItemOwned.mockResolvedValueOnce({
      success: false,
      error: "Failed to update item status",
    })
    render(<ItemRow gearTypes={GEAR_TYPES} item={SUGGESTED} />)

    await user.click(screen.getByRole("switch"))

    expect(screen.getByText("Failed to update item status")).toBeTruthy()
  })

  it("demotes an owned item back to suggested via the switch", async () => {
    const user = userEvent.setup()
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

    await user.click(screen.getByRole("switch"))

    expect(mockSetItemOwned).toHaveBeenCalledWith(OWNED.id, false)
  })

  it("deletes the item after confirming in the dialog", async () => {
    const user = userEvent.setup()
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

    await user.click(screen.getByRole("button", { name: /delete/i }))
    await user.click(screen.getByRole("button", { name: /^delete$/i }))

    expect(mockDeleteItem).toHaveBeenCalledWith(OWNED.id)
  })

  it("displays an error when deleting an item fails", async () => {
    const user = userEvent.setup()
    mockDeleteItem.mockResolvedValueOnce({
      success: false,
      error: "Cannot delete item in use",
    })
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

    await user.click(screen.getByRole("button", { name: /delete/i }))
    await user.click(screen.getByRole("button", { name: /^delete$/i }))

    expect(screen.getByText("Cannot delete item in use")).toBeTruthy()
  })

  it("does not delete when the dialog is cancelled", async () => {
    const user = userEvent.setup()
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

    await user.click(screen.getByRole("button", { name: /delete/i }))
    await user.click(screen.getByRole("button", { name: /cancel/i }))

    expect(mockDeleteItem).not.toHaveBeenCalled()
  })

  it("offers an opt-in toggle for an item not yet flagged default-pack", () => {
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)
    const toggle = screen.getByRole("button", { name: /add.*trip checklist/i })
    expect(toggle.getAttribute("aria-pressed")).toBe("false")
  })

  it("shows the toggle pressed for an item already flagged default-pack", () => {
    render(<ItemRow gearTypes={GEAR_TYPES} item={ALWAYS_PACKED} />)
    const toggle = screen.getByRole("button", { name: /trip checklist/i })
    expect(toggle.getAttribute("aria-pressed")).toBe("true")
  })

  it("opts an item into default-pack", async () => {
    const user = userEvent.setup()
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

    await user.click(screen.getByRole("button", { name: /add.*trip checklist/i }))

    expect(mockToggleDefaultPack).toHaveBeenCalledWith(OWNED.id, true)
  })

  it("clears default-pack — don't suggest again on future trips", async () => {
    const user = userEvent.setup()
    render(<ItemRow gearTypes={GEAR_TYPES} item={ALWAYS_PACKED} />)

    await user.click(screen.getByRole("button", { name: /trip checklist/i }))

    expect(mockToggleDefaultPack).toHaveBeenCalledWith(ALWAYS_PACKED.id, false)
  })

  it("displays an error when toggling default-pack fails", async () => {
    const user = userEvent.setup()
    mockToggleDefaultPack.mockResolvedValueOnce({
      success: false,
      error: "Failed to update default pack setting",
    })
    render(<ItemRow gearTypes={GEAR_TYPES} item={OWNED} />)

    await user.click(screen.getByRole("button", { name: /add.*trip checklist/i }))

    expect(screen.getByText("Failed to update default pack setting")).toBeTruthy()
  })
})
