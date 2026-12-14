import { describe, expect, it } from "vitest"

import { GEAR_NATURE, type GearType } from "@/lib/dtos/gear-type"
import { closestGearTypes, exactGearType } from "@/lib/inventory/suggest"

function type(name: string, nature: GearType["nature"] = GEAR_NATURE.SHAREABLE): GearType {
  return { id: name, slug: name.toLowerCase(), name, nature } as GearType
}

const TYPES = [
  type("Paddle"),
  type("Paddle float"),
  type("Tow line"),
  type("First aid kit"),
  type("Repair kit"),
  type("Dry bag"),
  type("Water"),
  type("Water filter / purification"),
  type("Water bottle / bladder"),
  type("Helmet", GEAR_NATURE.PERSONAL),
]

const names = (text: string) => closestGearTypes(text, TYPES).map((found) => found.name)

describe("closestGearTypes", () => {
  it.each([
    ["tow", ["Tow line"]],
    ["Group tow line", ["Tow line"]],
    ["towline", ["Tow line"]],
    ["group first aid kit", ["First aid kit"]],
    ["dry bags", ["Dry bag"]],
  ])("narrows %j to the one closest type", (typed, expected) => {
    expect(names(typed)).toEqual(expected)
  })

  it("offers the few that tie when the words do not decide it, the fullest match first", () => {
    expect(names("kit")).toEqual(["Repair kit", "First aid kit"])
    expect(names("Spare paddle (split)")).toEqual(["Paddle", "Paddle float"])
  })

  it("never offers more than three", () => {
    expect(names("water")).toEqual([
      "Water",
      "Water bottle / bladder",
      "Water filter / purification",
    ])
  })

  it.each(["", "  ", "t", "spare", "anchor"])("offers nothing for %j", (typed) => {
    expect(names(typed)).toEqual([])
  })

  it("never offers personal gear, which the group cannot need", () => {
    expect(names("helmet")).toEqual([])
  })
})

describe("exactGearType", () => {
  it("finds a type named in full, whatever the case or spacing, personal ones included", () => {
    expect(exactGearType("  TOW line ", TYPES)?.name).toBe("Tow line")
    expect(exactGearType("helmet", TYPES)?.name).toBe("Helmet")
  })

  it("is nothing for part of a name", () => {
    expect(exactGearType("tow", TYPES)).toBeNull()
  })
})
