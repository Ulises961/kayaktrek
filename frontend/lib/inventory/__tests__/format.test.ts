import { describe, it, expect } from "vitest"
import {
  bucketByCategory,
  gearTypeNoun,
  nameSaysGearType,
  packProgress,
  UNCATEGORISED_LABEL,
} from "../format"

describe("bucketByCategory", () => {
  it("buckets entries by trimmed, case-folded category, displaying first-seen casing", () => {
    const entries = [
      { name: "Flares", category: "Safety" },
      { name: "VHF", category: " safety " },
      { name: "Stove", category: "Cooking" },
    ]
    const buckets = bucketByCategory(entries, (e) => e.category)
    expect(buckets.map((b) => b.label)).toEqual(["Safety", "Cooking"])
    expect(buckets[0].entries.map((e) => e.name)).toEqual(["Flares", "VHF"])
  })

  describe("with the item categories", () => {
    const categories = [
      { slug: "gear", name: "Gear" },
      { slug: "first_aid", name: "First Aid" },
    ]

    it("shows a stored slug as the category's name, keyed by the slug", () => {
      const buckets = bucketByCategory(
        [{ name: "Group first aid kit", category: "first_aid" }],
        (e) => e.category,
        categories,
      )
      expect(buckets.map((b) => [b.key, b.label])).toEqual([["first_aid", "First Aid"]])
    })

    it("merges the slug with the category's name typed by hand, in any case", () => {
      const entries = [
        { name: "Group first aid kit", category: "first_aid" },
        { name: "Burn gel", category: "first aid" },
        { name: "Splint", category: " First Aid " },
      ]
      const buckets = bucketByCategory(entries, (e) => e.category, categories)
      expect(buckets.map((b) => b.label)).toEqual(["First Aid"])
      expect(buckets[0].entries.map((e) => e.name)).toEqual([
        "Group first aid kit",
        "Burn gel",
        "Splint",
      ])
    })

    it("keeps free text that matches no category as typed", () => {
      const buckets = bucketByCategory(
        [{ name: "Stove", category: "My_stuff" }],
        (e) => e.category,
        categories,
      )
      expect(buckets.map((b) => b.label)).toEqual(["My_stuff"])
    })
  })

  it("sends null, undefined and blank categories to a trailing Uncategorised bucket", () => {
    const entries = [
      { name: "Rope", category: null },
      { name: "Flares", category: "Safety" },
      { name: "Tape", category: "   " },
      { name: "Mystery", category: undefined },
    ]
    const buckets = bucketByCategory(entries, (e) => e.category)
    expect(buckets.map((b) => b.label)).toEqual(["Safety", UNCATEGORISED_LABEL])
    expect(buckets[1].entries.map((e) => e.name)).toEqual(["Rope", "Tape", "Mystery"])
  })

  it("returns no buckets for an empty list", () => {
    expect(bucketByCategory([], () => null)).toEqual([])
  })
})

describe("packProgress", () => {
  it("counts checked entries against the total", () => {
    expect(
      packProgress([{ checked: true }, { checked: false }, { checked: null }, { checked: true }]),
    ).toEqual({ packed: 2, total: 4 })
  })

  it("handles an empty kit", () => {
    expect(packProgress([])).toEqual({ packed: 0, total: 0 })
  })
})

describe("gearTypeNoun", () => {
  it("lower-cases a type's name to sit mid-sentence", () => {
    expect(gearTypeNoun("Paddle")).toBe("paddle")
    expect(gearTypeNoun("Chart + waterproof case")).toBe("chart + waterproof case")
  })

  it("keeps an acronym as written", () => {
    expect(gearTypeNoun("VHF radio")).toBe("VHF radio")
    expect(gearTypeNoun("PLB / EPIRB")).toBe("PLB / EPIRB")
  })
})

describe("nameSaysGearType", () => {
  it("is true when the item's name already says what it is", () => {
    expect(nameSaysGearType("Paddle", "Paddle")).toBe(true)
    expect(nameSaysGearType("Spare paddle", "Paddle")).toBe(true)
    expect(nameSaysGearType("Deck compass", "Compass")).toBe(true)
    expect(nameSaysGearType("Dry bags", "Dry bag")).toBe(true)
  })

  it("reads a type by its main phrase, before any alternative or detail", () => {
    expect(nameSaysGearType("Tent", "Tent / tarp")).toBe(true)
    expect(nameSaysGearType("Old PFD", "PFD (buoyancy aid)")).toBe(true)
    expect(nameSaysGearType("Head torch + batteries", "Head torch")).toBe(true)
    expect(nameSaysGearType("Mug", "Mug + utensils")).toBe(true)
  })

  it("accepts a name that is the start of the type's", () => {
    expect(nameSaysGearType("VHF", "VHF radio")).toBe(true)
  })

  it("is false when the name does not say it", () => {
    expect(nameSaysGearType("Werner Camano", "Paddle")).toBe(false)
    expect(nameSaysGearType("Daily meals", "Food")).toBe(false)
    expect(nameSaysGearType("Hilleberg Soulo", "Tent / tarp")).toBe(false)
  })
})
