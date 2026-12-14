import { describe, it, expect } from "vitest"
import { COVER_CAUTION, coverCandidates, coverCautions, isDocumentRequirement } from "../cover"
import { GEAR_NATURE, type GearType } from "@/lib/dtos/gear-type"
import type { Item } from "@/lib/dtos/item"
import type { TripRequirement } from "@/lib/dtos/inventory"

const ME = "01952f1a-0000-7000-8000-00000000a001"
const SOMEONE_ELSE = "01952f1a-0000-7000-8000-00000000a002"

const PADDLE: GearType = { slug: "paddle", name: "Paddle", nature: GEAR_NATURE.SHAREABLE }
const TOW_LINE: GearType = { slug: "tow_line", name: "Tow line", nature: GEAR_NATURE.SHAREABLE }
const PFD: GearType = { slug: "pfd", name: "PFD (buoyancy aid)", nature: GEAR_NATURE.PERSONAL }

function item(
  id: string,
  name: string,
  gearType: GearType | null,
  status: Item["status"] = "owned",
): Item {
  return { id: `01952f1a-0000-7000-8000-0000000001${id}`, name, gearType, status }
}

function requirement(
  id: string,
  name: string,
  gearType: GearType | null,
  contributions: { userId: string; itemId: string }[] = [],
): TripRequirement {
  return {
    id: `01952f1a-0000-7000-8000-0000000002${id}`,
    name,
    gearType,
    contributions: contributions.map(({ userId, itemId }) => ({
      member: { user: { id: userId, username: "someone", name: "Someone" } },
      item: { id: itemId },
    })),
  }
}

const werner = item("01", "Werner paddle", PADDLE)
const splitPaddle = item("02", "Split paddle", PADDLE)
const towLine = item("03", "Tow line", TOW_LINE)
const pfd = item("04", "PFD", PFD)
const throwBag = item("05", "Throw bag", null)
const suggestedPaddle = item("06", "Carbon paddle", PADDLE, "suggested")

describe("coverCandidates", () => {
  it("offers only my owned items of the requirement's type", () => {
    const spare = requirement("01", "Spare paddle (split)", PADDLE)
    const candidates = coverCandidates(
      spare,
      [werner, towLine, pfd, throwBag, suggestedPaddle],
      [spare],
      ME,
    )
    expect(candidates).toEqual([werner])
  })

  it("leaves out an item already covering another requirement on this trip", () => {
    const spare = requirement("01", "Spare paddle (split)", PADDLE)
    const secondSpare = requirement("02", "Second spare paddle", PADDLE, [
      { userId: ME, itemId: werner.id! },
    ])
    const candidates = coverCandidates(spare, [werner, splitPaddle], [spare, secondSpare], ME)
    expect(candidates).toEqual([splitPaddle])
  })

  it("does not mistake someone else's contribution for one of mine", () => {
    const spare = requirement("01", "Spare paddle (split)", PADDLE)
    const other = requirement("02", "Second spare paddle", PADDLE, [
      { userId: SOMEONE_ELSE, itemId: werner.id! },
    ])
    expect(coverCandidates(spare, [werner], [spare, other], ME)).toEqual([werner])
  })

  it("offers any owned item that is not personal gear for an untyped requirement", () => {
    const custom = requirement("03", "Something for the group", null)
    const candidates = coverCandidates(
      custom,
      [werner, towLine, pfd, throwBag, suggestedPaddle],
      [custom],
      ME,
    )
    expect(candidates).toEqual([werner, towLine, throwBag])
  })

  it("offers nothing when I own nothing of the type", () => {
    const towing = requirement("04", "Group tow line", TOW_LINE)
    expect(coverCandidates(towing, [werner, pfd], [towing], ME)).toEqual([])
  })
})

describe("coverCautions", () => {
  it("lets a second item of a type go straight through", () => {
    expect(coverCautions(werner, [werner, splitPaddle], new Set())).toEqual([])
  })

  it("asks first when the item is the only one of its type I own", () => {
    expect(coverCautions(werner, [werner, towLine, suggestedPaddle], new Set())).toEqual([
      COVER_CAUTION.ONLY_ONE,
    ])
  })

  it("asks first when the item is on my own kit for this trip", () => {
    expect(coverCautions(werner, [werner, splitPaddle], new Set([werner.id!]))).toEqual([
      COVER_CAUTION.ON_MY_KIT,
    ])
  })

  it("names both reasons when both hold", () => {
    expect(coverCautions(werner, [werner], new Set([werner.id!]))).toEqual([
      COVER_CAUTION.ON_MY_KIT,
      COVER_CAUTION.ONLY_ONE,
    ])
  })

  it("cannot call an untyped item the only one of its type", () => {
    expect(coverCautions(throwBag, [throwBag], new Set())).toEqual([])
  })
})

describe("isDocumentRequirement", () => {
  const permits = { ...requirement("09", "Permits / licences", null), category: "travel" }

  it("is paperwork when it is under travel and no gear type fills it", () => {
    expect(isDocumentRequirement(permits)).toBe(true)
  })

  it.each([
    ["typed travel gear", { ...permits, gearType: TOW_LINE }],
    ["untyped gear elsewhere", { ...permits, category: "safety" }],
  ])("is not paperwork for %s", (_case, candidate) => {
    expect(isDocumentRequirement(candidate)).toBe(false)
  })
})
