import { describe, it, expect, vi, beforeEach } from "vitest"
import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const {
  mockAddRequirement,
  mockRemoveRequirement,
  mockContributeItem,
  mockUnclaimRequirement,
  mockRefresh,
} = vi.hoisted(() => ({
  mockAddRequirement: vi.fn(),
  mockRemoveRequirement: vi.fn(),
  mockContributeItem: vi.fn(),
  mockUnclaimRequirement: vi.fn(),
  mockRefresh: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}))

vi.mock("@/lib/inventory/actions", () => ({
  addRequirement: mockAddRequirement,
  removeRequirement: mockRemoveRequirement,
  contributeItem: mockContributeItem,
  unclaimRequirement: mockUnclaimRequirement,
}))

vi.mock("@/lib/inventory/gear-type-actions", () => ({ createGearType: vi.fn() }))

import { RequirementsChecklist } from "../requirements-checklist"
import type { TripRequirement } from "@/lib/dtos/inventory"
import type { Item } from "@/lib/dtos/item"
import { GEAR_NATURE, type GearType } from "@/lib/dtos/gear-type"

const INVENTORY_ID = "01952f1a-0000-7000-8000-000000000c01"
const TRIP_ID = "01952f1a-0000-7000-8000-000000000d01"
const REQ_MINE = "01952f1a-0000-7000-8000-000000000b01"
const REQ_OTHERS = "01952f1a-0000-7000-8000-000000000b02"
const REQ_COVERED_BY_ME = "01952f1a-0000-7000-8000-000000000b03"
const ITEM_ID = "01952f1a-0000-7000-8000-000000000a01"
const LIFE_JACKET_ID = "01952f1a-0000-7000-8000-000000000a03"

const REQ_SPARE = "01952f1a-0000-7000-8000-000000000b04"
const WERNER_ID = "01952f1a-0000-7000-8000-000000000a04"
const SPLIT_PADDLE_ID = "01952f1a-0000-7000-8000-000000000a05"
const TOW_LINE_ITEM_ID = "01952f1a-0000-7000-8000-000000000a06"
const PFD_ITEM_ID = "01952f1a-0000-7000-8000-000000000a07"

const PADDLE: GearType = {
  id: "01952f1a-0000-7000-8000-000000000f01",
  slug: "paddle",
  name: "Paddle",
  nature: GEAR_NATURE.SHAREABLE,
}
const TOW_LINE: GearType = {
  id: "01952f1a-0000-7000-8000-000000000f02",
  slug: "tow_line",
  name: "Tow line",
  nature: GEAR_NATURE.SHAREABLE,
}
const PFD: GearType = {
  id: "01952f1a-0000-7000-8000-000000000f03",
  slug: "pfd",
  name: "PFD (buoyancy aid)",
  nature: GEAR_NATURE.PERSONAL,
}

const ME = "01952f1a-0000-7000-8000-000000000e01"
const OTHER = "01952f1a-0000-7000-8000-000000000e02"

const ME_MEMBER = { id: "m-me", user: { id: ME, username: "me", name: "Mia" } }
const OTHER_MEMBER = { id: "m-other", user: { id: OTHER, username: "ozzy", name: "Ozzy" } }

const OWNED_ITEM: Item = { id: ITEM_ID, name: "Bilge pump", status: "owned" }
const SUGGESTED_ITEM: Item = {
  id: "01952f1a-0000-7000-8000-000000000a02",
  name: "Spare paddle",
  status: "suggested",
}
// Owned but not yet contributed to anything — the one item that should remain
// offered in every open requirement's picker.
const OWNED_ITEM_2: Item = {
  id: LIFE_JACKET_ID,
  name: "Life jacket",
  status: "owned",
}

// Proposed by me, uncovered → I may remove it and contribute to it.
const REQ_PROPOSED_BY_ME: TripRequirement = {
  id: REQ_MINE,
  name: "Tow line",
  status: "needed",
  proposedBy: ME_MEMBER,
  contributions: [],
}

// Proposed by someone else, covered by them → I cannot remove or withdraw,
// but I may still contribute a second one.
const REQ_PROPOSED_BY_OTHER: TripRequirement = {
  id: REQ_OTHERS,
  name: "First aid kit",
  status: "covered",
  proposedBy: OTHER_MEMBER,
  contributions: [
    { id: "c1", member: OTHER_MEMBER, item: { id: "x", name: "Trauma kit" }, checked: false },
  ],
}

// Covered by me → I may withdraw my own contribution.
const REQ_COVERED_BY_ME_FIXTURE: TripRequirement = {
  id: REQ_COVERED_BY_ME,
  name: "Bilge pump",
  status: "covered",
  proposedBy: OTHER_MEMBER,
  contributions: [
    { id: "c2", member: ME_MEMBER, item: { id: ITEM_ID, name: "Bilge pump" }, checked: false },
  ],
}

const REQUIREMENTS = [REQ_PROPOSED_BY_ME, REQ_PROPOSED_BY_OTHER, REQ_COVERED_BY_ME_FIXTURE]

function renderChecklist(
  overrides: Partial<React.ComponentProps<typeof RequirementsChecklist>> = {},
) {
  return render(
    <RequirementsChecklist
      inventoryId={INVENTORY_ID}
      tripId={TRIP_ID}
      requirements={REQUIREMENTS}
      categories={[]}
      gearTypes={[]}
      myItems={[OWNED_ITEM, OWNED_ITEM_2, SUGGESTED_ITEM]}
      myKitItemIds={[]}
      canManage={true}
      currentUserId={ME}
      {...overrides}
    />,
  )
}

describe("RequirementsChecklist", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockAddRequirement.mockResolvedValue({ success: true })
    mockRemoveRequirement.mockResolvedValue({ success: true })
    mockContributeItem.mockResolvedValue({ success: true })
    mockUnclaimRequirement.mockResolvedValue({ success: true })
  })

  it("renders each requirement with its status", () => {
    renderChecklist()
    expect(screen.getByText("Tow line")).toBeTruthy()
    expect(screen.getByText("First aid kit")).toBeTruthy()
    expect(screen.getAllByText(/needed/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/covered/i).length).toBeGreaterThan(0)
  })

  it("shows every contribution as a stacked contributor avatar plus item name", () => {
    renderChecklist()
    // Other member's contribution on a requirement I didn't propose: the item
    // name stays visible text, the contributor rides the avatar's tooltip
    // (M12 §P — LogCard's endorser-stack idiom).
    expect(screen.getByText(/Trauma kit/)).toBeTruthy()
    expect(screen.getByTitle(/Ozzy — Trauma kit/)).toBeTruthy()
  })

  it("groups by trimmed, case-folded free-text category with a trailing Uncategorised bucket", () => {
    renderChecklist({
      requirements: [
        { ...REQ_PROPOSED_BY_ME, category: "Safety" },
        { ...REQ_PROPOSED_BY_OTHER, category: " safety " },
        REQ_COVERED_BY_ME_FIXTURE, // null category — must not be silently dropped
      ],
    })
    const labels = screen
      .getAllByText(/^(safety|uncategorised)$/i)
      .filter((el) => el.tagName === "P")
    expect(labels.map((el) => el.textContent)).toEqual(["Safety", "Uncategorised"])
    // The whitespace-cased duplicate landed in the first-seen-cased bucket.
    expect(screen.getByText("First aid kit")).toBeTruthy()
    // Requirement name + its contribution's item name both render.
    expect(screen.getAllByText("Bilge pump").length).toBeGreaterThan(0)
  })

  it("heads a group stored under a category slug with that category's name", () => {
    renderChecklist({
      requirements: [
        { ...REQ_PROPOSED_BY_ME, category: "first_aid" },
        { ...REQ_PROPOSED_BY_OTHER, category: "First aid" },
      ],
      categories: [{ slug: "first_aid", name: "First Aid" }],
    })
    const labels = screen.getAllByText(/first.aid/i).filter((el) => el.tagName === "P")
    expect(labels.map((el) => el.textContent)).toEqual(["First Aid"])
  })

  it("shows Remove only on requirements the current user proposed", () => {
    renderChecklist()
    expect(screen.queryByRole("button", { name: /remove tow line/i })).toBeTruthy()
    expect(screen.queryByRole("button", { name: /remove first aid kit/i })).toBeNull()
  })

  it("shows Withdraw only on the current user's own contribution", () => {
    renderChecklist()
    // Exactly one Withdraw — on REQ_COVERED_BY_ME, not on the other-covered req.
    expect(screen.getAllByRole("button", { name: /withdraw/i })).toHaveLength(1)
  })

  it("offers a way to cover each requirement the user does not cover yet", () => {
    renderChecklist()
    // The bilge pump already covers a requirement, so the life jacket is the one thing left to
    // offer, and a single candidate is a single button.
    expect(screen.getByRole("button", { name: "Bring my Life jacket for Tow line" })).toBeTruthy()
    expect(
      screen.getByRole("button", { name: "Bring my Life jacket for First aid kit" }),
    ).toBeTruthy()
    expect(screen.queryByRole("button", { name: /for Bilge pump$/ })).toBeNull()
  })

  it("never offers an item the user does not own", () => {
    renderChecklist()
    expect(screen.queryByRole("button", { name: /Spare paddle/ })).toBeNull()
    expect(screen.queryByRole("option", { name: "Spare paddle" })).toBeNull()
  })

  it("covers a requirement with the one candidate in a click", async () => {
    const user = userEvent.setup()
    renderChecklist()
    await user.click(screen.getByRole("button", { name: "Bring my Life jacket for Tow line" }))
    expect(mockContributeItem).toHaveBeenCalledWith(INVENTORY_ID, REQ_MINE, LIFE_JACKET_ID, TRIP_ID)
    expect(mockRefresh).toHaveBeenCalled()
  })

  describe("with gear types", () => {
    const werner: Item = { id: WERNER_ID, name: "Werner paddle", status: "owned", gearType: PADDLE }
    const splitPaddle: Item = {
      id: SPLIT_PADDLE_ID,
      name: "Split paddle",
      status: "owned",
      gearType: PADDLE,
    }
    const towLine: Item = {
      id: TOW_LINE_ITEM_ID,
      name: "My tow line",
      status: "owned",
      gearType: TOW_LINE,
    }
    const pfd: Item = { id: PFD_ITEM_ID, name: "Old PFD", status: "owned", gearType: PFD }
    const spare: TripRequirement = {
      id: REQ_SPARE,
      name: "Spare paddle (split)",
      status: "needed",
      proposedBy: OTHER_MEMBER,
      gearType: PADDLE,
      contributions: [],
    }

    it("offers only the user's items of the requirement's type", async () => {
      const user = userEvent.setup()
      renderChecklist({ requirements: [spare], myItems: [werner, splitPaddle, towLine, pfd] })
      const picker = screen.getByRole("combobox", { name: "Contribute to Spare paddle (split)" })
      expect(
        within(picker)
          .getAllByRole("option")
          .map((option) => option.textContent),
      ).toEqual(["Choose what to bring…", "Werner paddle", "Split paddle"])
      // A second paddle goes straight through: the user still has one of their own.
      await user.selectOptions(picker, SPLIT_PADDLE_ID)
      expect(mockContributeItem).toHaveBeenCalledWith(
        INVENTORY_ID,
        REQ_SPARE,
        SPLIT_PADDLE_ID,
        TRIP_ID,
      )
    })

    it("never offers personal gear, even for an untyped requirement", () => {
      const custom: TripRequirement = { ...spare, name: "Something for the group", gearType: null }
      renderChecklist({ requirements: [custom], myItems: [pfd, towLine] })
      expect(
        screen.getByRole("button", { name: "Bring my My tow line for Something for the group" }),
      ).toBeTruthy()
      expect(screen.queryByText("Old PFD")).toBeNull()
    })

    it("says the user has none of the type, and where to add one", () => {
      renderChecklist({ requirements: [spare], myItems: [towLine] })
      expect(screen.getByText("You have no paddle to bring.")).toBeTruthy()
      expect(screen.getByRole("link", { name: "Add one to your gear" })).toHaveAttribute(
        "href",
        "/gear",
      )
    })

    it("asks first before lending the user's only item of its type, and brings it on confirm", async () => {
      const user = userEvent.setup()
      renderChecklist({ requirements: [spare], myItems: [werner, towLine] })
      await user.click(
        screen.getByRole("button", { name: "Bring my Werner paddle for Spare paddle (split)" }),
      )

      const dialog = screen.getByRole("alertdialog")
      expect(within(dialog).getByText("Lend your Werner paddle to the group?")).toBeTruthy()
      expect(within(dialog).getByText("It is the only paddle you own.")).toBeTruthy()
      expect(mockContributeItem).not.toHaveBeenCalled()

      await user.click(within(dialog).getByRole("button", { name: "Bring it" }))
      expect(mockContributeItem).toHaveBeenCalledWith(INVENTORY_ID, REQ_SPARE, WERNER_ID, TRIP_ID)
    })

    it("asks first before lending an item on the user's own kit, and leaves it on cancel", async () => {
      const user = userEvent.setup()
      renderChecklist({
        requirements: [spare],
        myItems: [werner, splitPaddle],
        myKitItemIds: [WERNER_ID],
      })
      await user.selectOptions(
        screen.getByRole("combobox", { name: "Contribute to Spare paddle (split)" }),
        WERNER_ID,
      )

      const dialog = screen.getByRole("alertdialog")
      expect(within(dialog).getByText("It is on your own kit for this trip.")).toBeTruthy()
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }))

      expect(mockContributeItem).not.toHaveBeenCalled()
      expect(screen.queryByRole("alertdialog")).toBeNull()
      expect(
        (
          screen.getByRole("combobox", {
            name: "Contribute to Spare paddle (split)",
          }) as HTMLSelectElement
        ).value,
      ).toBe("")
    })

    it("adds a requirement with a shareable type, leaving the category to the type", async () => {
      const user = userEvent.setup()
      renderChecklist({
        gearTypes: [PADDLE, TOW_LINE, PFD],
        categories: [{ slug: "gear", name: "Gear" }],
      })
      const typePicker = screen.getByRole("combobox", { name: "Gear type" })
      expect(within(typePicker).queryByRole("option", { name: PFD.name })).toBeNull()

      await user.type(screen.getByPlaceholderText(/add a requirement/i), "Second spare")
      await user.selectOptions(typePicker, PADDLE.name)
      // The type carries its own category, so the category choice goes away.
      expect(screen.queryByRole("combobox", { name: /^category$/i })).toBeNull()
      await user.click(screen.getByRole("button", { name: /^add$/i }))

      expect(mockAddRequirement).toHaveBeenCalledWith(
        INVENTORY_ID,
        { name: "Second spare", category: undefined, gearTypeId: PADDLE.id },
        TRIP_ID,
      )
      expect((screen.getByRole("combobox", { name: "Gear type" }) as HTMLSelectElement).value).toBe(
        "",
      )
    })
  })

  it("withdraws the current user's own contribution", async () => {
    const user = userEvent.setup()
    renderChecklist()
    await user.click(screen.getByRole("button", { name: /withdraw/i }))
    expect(mockUnclaimRequirement).toHaveBeenCalledWith(INVENTORY_ID, REQ_COVERED_BY_ME, TRIP_ID)
  })

  it("removes a proposed requirement after confirming in the dialog", async () => {
    const user = userEvent.setup()
    renderChecklist()
    await user.click(screen.getByRole("button", { name: /remove tow line/i }))
    await user.click(screen.getByRole("button", { name: /^remove$/i }))
    expect(mockRemoveRequirement).toHaveBeenCalledWith(INVENTORY_ID, REQ_MINE, TRIP_ID)
  })

  it("does not remove a requirement when the dialog is cancelled", async () => {
    const user = userEvent.setup()
    renderChecklist()
    await user.click(screen.getByRole("button", { name: /remove tow line/i }))
    await user.click(screen.getByRole("button", { name: /cancel/i }))
    expect(mockRemoveRequirement).not.toHaveBeenCalled()
  })

  it("leaves out an item the user already contributed to another requirement", () => {
    // I've already contributed the bilge pump to REQ_COVERED_BY_ME — it should
    // not also be offered for the still-open Tow line requirement.
    renderChecklist()
    expect(screen.queryByRole("button", { name: "Bring my Bilge pump for Tow line" })).toBeNull()
  })

  it("adds a requirement from the inline form", async () => {
    const user = userEvent.setup()
    renderChecklist()
    await user.type(screen.getByPlaceholderText(/add a requirement/i), "Flares")
    await user.click(screen.getByRole("button", { name: /^add$/i }))
    expect(mockAddRequirement).toHaveBeenCalledWith(
      INVENTORY_ID,
      expect.objectContaining({ name: "Flares" }),
      TRIP_ID,
    )
  })

  it("offers the item categories as the choice, sends the chosen one's slug and resets after adding", async () => {
    const user = userEvent.setup()
    renderChecklist({
      categories: [
        { slug: "gear", name: "Gear" },
        { slug: "first_aid", name: "First Aid" },
      ],
    })
    const picker = screen.getByRole("combobox", { name: /^category$/i }) as HTMLSelectElement
    expect(
      within(picker)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["No category", "Gear", "First Aid"])

    await user.type(screen.getByPlaceholderText(/add a requirement/i), "Burn gel")
    await user.selectOptions(picker, "First Aid")
    await user.click(screen.getByRole("button", { name: /^add$/i }))

    expect(mockAddRequirement).toHaveBeenCalledWith(
      INVENTORY_ID,
      { name: "Burn gel", category: "first_aid" },
      TRIP_ID,
    )
    expect(picker.value).toBe("")
  })

  it("adds a requirement with no category when none is chosen", async () => {
    const user = userEvent.setup()
    renderChecklist({ categories: [{ slug: "gear", name: "Gear" }] })
    await user.type(screen.getByPlaceholderText(/add a requirement/i), "Flares")
    await user.click(screen.getByRole("button", { name: /^add$/i }))
    expect(mockAddRequirement).toHaveBeenCalledWith(
      INVENTORY_ID,
      { name: "Flares", category: undefined },
      TRIP_ID,
    )
  })

  it("hides management controls when the user cannot manage", () => {
    renderChecklist({ canManage: false })
    expect(screen.queryByPlaceholderText(/add a requirement/i)).toBeNull()
  })

  it("displays an error when adding a requirement fails", async () => {
    const user = userEvent.setup()
    mockAddRequirement.mockResolvedValueOnce({
      success: false,
      error: "Requirement name too long",
    })
    renderChecklist()

    await user.type(screen.getByPlaceholderText(/add a requirement/i), "Flares")
    await user.click(screen.getByRole("button", { name: /^add$/i }))

    expect(screen.getByText("Requirement name too long")).toBeTruthy()
  })

  it("displays an error when removing a requirement fails", async () => {
    const user = userEvent.setup()
    mockRemoveRequirement.mockResolvedValueOnce({
      success: false,
      error: "Cannot remove covered requirement",
    })
    renderChecklist()

    await user.click(screen.getByRole("button", { name: /remove tow line/i }))
    await user.click(screen.getByRole("button", { name: /^remove$/i }))

    expect(screen.getByText("Cannot remove covered requirement")).toBeTruthy()
  })

  it("displays an error when contributing an item fails", async () => {
    const user = userEvent.setup()
    mockContributeItem.mockResolvedValueOnce({
      success: false,
      error: "Item already contributed elsewhere",
    })
    renderChecklist()

    await user.click(screen.getByRole("button", { name: "Bring my Life jacket for Tow line" }))

    expect(screen.getByText("Item already contributed elsewhere")).toBeTruthy()
  })

  it("displays an error when withdrawing a contribution fails", async () => {
    const user = userEvent.setup()
    mockUnclaimRequirement.mockResolvedValueOnce({
      success: false,
      error: "Cannot withdraw from completed requirement",
    })
    renderChecklist()

    await user.click(screen.getByRole("button", { name: /withdraw/i }))

    expect(screen.getByText("Cannot withdraw from completed requirement")).toBeTruthy()
  })
})
