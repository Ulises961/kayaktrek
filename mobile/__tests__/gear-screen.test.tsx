import { ITEM_STATUS } from "@shared/dtos/item"
import { fireEvent, render, waitFor, within } from "@testing-library/react-native"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"
import { Alert } from "react-native"

import GearScreen from "../app/(app)/(drawer)/(gear)/gear/index"
import { loadGearCache, saveGearCache } from "../lib/db/gear-cache"
import {
  deleteItem,
  getGearTypes,
  getItemCategories,
  getMyItems,
  markItemOwned,
  setDefaultPack,
  setItemGearType,
} from "../lib/inventory/actions"
import { useIsOffline } from "../lib/network/use-is-offline"

jest.mock("../lib/inventory/actions", () => ({
  getMyItems: jest.fn(),
  getItemCategories: jest.fn(),
  getGearTypes: jest.fn(),
  createGearType: jest.fn(),
  setItemGearType: jest.fn(),
  markItemOwned: jest.fn(),
  createItem: jest.fn(),
  setDefaultPack: jest.fn(),
  deleteItem: jest.fn(),
}))
jest.mock("../lib/db/gear-cache", () => ({
  loadGearCache: jest.fn(),
  saveGearCache: jest.fn(),
}))
jest.mock("../lib/network/use-is-offline", () => ({ useIsOffline: jest.fn(() => false) }))
jest.mock("../lib/db/cache-freshness", () => ({
  ...jest.requireActual("../lib/db/cache-freshness"),
  readCachedAt: jest.fn(async () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()),
}))

const mockGetItems = getMyItems as jest.Mock
const mockGetCategories = getItemCategories as jest.Mock
const mockGetGearTypes = getGearTypes as jest.Mock
const mockSetGearType = setItemGearType as jest.Mock
const mockSetDefault = setDefaultPack as jest.Mock
const mockMarkOwned = markItemOwned as jest.Mock
const mockDelete = deleteItem as jest.Mock
const mockLoadGearCache = loadGearCache as jest.Mock
const mockSaveGearCache = saveGearCache as jest.Mock
const mockUseIsOffline = useIsOffline as jest.Mock

const PADDLE_TYPE = { id: "type-paddle", slug: "paddle", name: "Paddle", nature: "shareable" }
const DRYSUIT_TYPE = { id: "type-drysuit", slug: "drysuit", name: "Drysuit", nature: "personal" }

const PADDLE = {
  id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a01",
  name: "Werner Camano",
  defaultPack: true,
  category: { id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4b01", slug: "paddling", name: "Paddling" },
  gearType: PADDLE_TYPE,
}
const TENT = {
  id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a02",
  name: "Hilleberg Soulo",
  defaultPack: false,
  category: { id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4b02", slug: "camping", name: "Camping" },
}
const UNFILED = { id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a03", name: "Spare cag", defaultPack: false }

const CATEGORIES = [PADDLE.category, TENT.category]

function confirmAlert(buttonText: string) {
  const spy = Alert.alert as unknown as jest.Mock
  const buttons = spy.mock.calls.at(-1)?.[2] as { text: string; onPress?: () => void }[] | undefined
  const button = buttons?.find((entry) => entry.text === buttonText)
  if (!button) throw new Error(`no "${buttonText}" button in the last alert`)
  button.onPress?.()
}

beforeEach(() => {
  jest.clearAllMocks()
  mockGetItems.mockResolvedValue([PADDLE, TENT, UNFILED])
  mockGetCategories.mockResolvedValue(CATEGORIES)
  mockGetGearTypes.mockResolvedValue([PADDLE_TYPE, DRYSUIT_TYPE])
  mockLoadGearCache.mockResolvedValue([])
  mockSaveGearCache.mockResolvedValue(undefined)
  mockUseIsOffline.mockReturnValue(false)
  jest.spyOn(Alert, "alert").mockImplementation(() => {})
})

describe("GearScreen", () => {
  it("lists the paddler's own gear", async () => {
    const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Werner Camano")).toBeTruthy()
    expect(await findByText("Hilleberg Soulo")).toBeTruthy()
  })

  it("groups gear under its category", async () => {
    // By testID: each category name now appears twice — as a filter chip and as this
    // heading — so a by-text query matches two nodes.
    const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByTestId("section-Paddling")).toBeTruthy()
    expect(await findByTestId("section-Camping")).toBeTruthy()
  })

  it("still shows an item that has no category", async () => {
    // Category is nullish on the DTO, and an uncategorised item silently vanishing
    // from the closet is worse than an "Uncategorised" heading.
    const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Spare cag")).toBeTruthy()
  })

  it("says the closet is empty rather than rendering nothing", async () => {
    mockGetItems.mockResolvedValue([])

    const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText(/no gear yet/i)).toBeTruthy()
  })

  it("shows the server's error and can retry", async () => {
    mockGetItems.mockRejectedValueOnce(new Error("Could not reach the server."))

    const { findByText, getByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
    expect(await findByText("Could not reach the server.")).toBeTruthy()

    mockGetItems.mockResolvedValue([PADDLE])
    await fireEvent.press(getByTestId("gear-retry"))

    expect(await findByText("Werner Camano")).toBeTruthy()
  })

  describe("category filters", () => {
    // Inside the list they scrolled away with it, and filtering meant scrolling back up.
    it("keeps the filter chips outside the list that scrolls", async () => {
      const { findByTestId, getByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await findByTestId("filter-all")

      const list = within(getByTestId("gear-list"))
      expect(list.queryByTestId("filter-all")).toBeNull()
      expect(list.queryByTestId(`filter-${TENT.category.slug}`)).toBeNull()
    })

    it("offers a filter chip per category the closet actually uses", async () => {
      // Driven by the items on hand, not the full category list: a chip that filters
      // to an empty closet is a dead control.
      const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      expect(await findByTestId(`filter-${PADDLE.category.slug}`)).toBeTruthy()
      expect(await findByTestId(`filter-${TENT.category.slug}`)).toBeTruthy()
    })

    it("offers a chip for uncategorised gear when there is some", async () => {
      const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      expect(await findByTestId("filter-uncategorised")).toBeTruthy()
    })

    it("offers no uncategorised chip when everything is filed", async () => {
      mockGetItems.mockResolvedValue([PADDLE, TENT])

      const { queryByTestId, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await findByText("Werner Camano")

      expect(queryByTestId("filter-uncategorised")).toBeNull()
    })

    it("shows only the chosen category once one is picked", async () => {
      const { findByTestId, queryByText, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`filter-${TENT.category.slug}`))

      expect(await findByText("Hilleberg Soulo")).toBeTruthy()
      expect(queryByText("Werner Camano")).toBeNull()
      expect(queryByText("Spare cag")).toBeNull()
    })

    it("adds to the selection rather than replacing it", async () => {
      // Multi-select, like Explore's seasons — "paddling and camping" is a real
      // question to ask of a kit list.
      const { findByTestId, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`filter-${TENT.category.slug}`))
      await fireEvent.press(await findByTestId(`filter-${PADDLE.category.slug}`))

      expect(await findByText("Hilleberg Soulo")).toBeTruthy()
      expect(await findByText("Werner Camano")).toBeTruthy()
    })

    it("clears the filter when the same chip is tapped again", async () => {
      const { findByTestId, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`filter-${TENT.category.slug}`))
      await fireEvent.press(await findByTestId(`filter-${TENT.category.slug}`))

      expect(await findByText("Werner Camano")).toBeTruthy()
      expect(await findByText("Spare cag")).toBeTruthy()
    })

    it("clears every filter from the All chip", async () => {
      const { findByTestId, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`filter-${TENT.category.slug}`))
      await fireEvent.press(await findByTestId("filter-all"))

      expect(await findByText("Werner Camano")).toBeTruthy()
      expect(await findByText("Spare cag")).toBeTruthy()
    })

    it("says so when a filter outlives the gear it matched", async () => {
      // The only way to an empty filtered list: the chips are derived from the gear on
      // hand, so a selected category always has something in it — until the last item
      // in it is deleted and the closet reloads with the filter still set. "No gear
      // yet" would be a lie there; the kit is present, the filter is hiding it.
      const { findByTestId, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`filter-${TENT.category.slug}`))
      await findByText("Hilleberg Soulo")

      mockDelete.mockResolvedValue(undefined)
      mockGetItems.mockResolvedValue([PADDLE, UNFILED])
      await fireEvent.press(await findByTestId(`delete-${TENT.id}`))
      confirmAlert("Delete")

      expect(await findByText(/nothing in those categories/i)).toBeTruthy()
    })
  })

  // The form itself is its own screen (M45), tested in new-gear-screen.test.tsx.
  describe("adding gear", () => {
    it("offers Add gear in the header while online", async () => {
      const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      expect(await findByTestId("gear-add-open")).not.toBeDisabled()
    })

    it("puts a category's gear on one card, a hairline between items", async () => {
      mockGetItems.mockResolvedValue([PADDLE, { ...PADDLE, id: "paddle-2", name: "Spare paddle" }])

      const { findByText, getAllByTestId } = await render(<GearScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await findByText("Spare paddle")

      expect(getAllByTestId("list-group-separator")).toHaveLength(1)
    })
  })

  // M44: what a piece of gear is decides which requirement it can cover.
  describe("gear types", () => {
    it("names the type beside a name that does not say it, and changes it", async () => {
      mockSetGearType.mockResolvedValue(undefined)
      const { findByLabelText, getByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      const paddleType = await findByLabelText(`Change the type of ${PADDLE.name}`)
      expect(paddleType).toHaveTextContent(PADDLE_TYPE.name)

      await fireEvent.press(paddleType)
      await fireEvent.press(getByText("No type"))

      await waitFor(() => expect(mockSetGearType).toHaveBeenCalledWith(PADDLE.id, null))
      await waitFor(() => expect(mockGetItems).toHaveBeenCalledTimes(2))
    })

    it("offers to change the type without repeating one the name already says", async () => {
      mockGetItems.mockResolvedValue([{ ...PADDLE, name: "Spare paddle" }])
      mockSetGearType.mockResolvedValue(undefined)
      const { findByLabelText, getByText, queryByText } = await render(<GearScreen />, {
        wrapper: WithCachedSurfaces,
      })

      const change = await findByLabelText("Change the type of Spare paddle")
      expect(change).toHaveTextContent("Change type")
      expect(queryByText(PADDLE_TYPE.name)).toBeNull()

      await fireEvent.press(change)
      await fireEvent.press(getByText("No type"))

      await waitFor(() => expect(mockSetGearType).toHaveBeenCalledWith(PADDLE.id, null))
    })

    it("asks an untyped item to be typed, and shows the server's refusal", async () => {
      mockSetGearType.mockRejectedValue(new Error("Unknown gear type"))
      // The tent alone, so "Paddle" on screen can only be the sheet's entry.
      mockGetItems.mockResolvedValue([TENT])
      const { findByLabelText, getByText, findByText } = await render(<GearScreen />, {
        wrapper: WithCachedSurfaces,
      })

      const setType = await findByLabelText(`Set the type of ${TENT.name}`)
      expect(setType).toHaveTextContent("Set type")
      await fireEvent.press(setType)
      await fireEvent.press(getByText(PADDLE_TYPE.name))

      expect(await findByText("Unknown gear type")).toBeTruthy()
    })

    it("cannot change a type offline", async () => {
      mockUseIsOffline.mockReturnValue(true)
      const { findByLabelText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      expect(await findByLabelText(`Change the type of ${PADDLE.name}`)).toBeDisabled()
    })
  })

  // Only owned gear can cover a requirement or go on a kit.
  describe("owning an item", () => {
    const UNOWNED = { ...TENT, status: null }

    it("marks an item the paddler has", async () => {
      mockGetItems.mockResolvedValue([UNOWNED])
      mockMarkOwned.mockResolvedValue(undefined)
      const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      await fireEvent.press(await findByText("I have this"))

      await waitFor(() => expect(mockMarkOwned).toHaveBeenCalledWith(TENT.id))
      await waitFor(() => expect(mockGetItems).toHaveBeenCalledTimes(2))
    })

    it("asks nothing about an item already owned", async () => {
      mockGetItems.mockResolvedValue([{ ...TENT, status: ITEM_STATUS.OWNED }])
      const { findByText, queryByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      await findByText(TENT.name)
      expect(queryByText("I have this")).toBeNull()
    })

    it("says why when it cannot be saved", async () => {
      mockGetItems.mockResolvedValue([UNOWNED])
      mockMarkOwned.mockRejectedValue(new Error("Could not reach the server."))
      const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

      await fireEvent.press(await findByText("I have this"))

      expect(await findByText("Could not reach the server.")).toBeTruthy()
    })

    it("cannot be marked offline", async () => {
      mockUseIsOffline.mockReturnValue(true)
      mockGetItems.mockResolvedValue([UNOWNED])
      const { findByText, getByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await findByText(TENT.name)

      expect(getByText("I have this")).toBeDisabled()
    })
  })

  describe("default pack", () => {
    it("toggles an item onto future trips", async () => {
      mockSetDefault.mockResolvedValue(undefined)

      const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`default-pack-${TENT.id}`))

      await waitFor(() => expect(mockSetDefault).toHaveBeenCalledWith(TENT.id, true))
    })

    it("toggles an already-default item back off", async () => {
      mockSetDefault.mockResolvedValue(undefined)

      const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`default-pack-${PADDLE.id}`))

      await waitFor(() => expect(mockSetDefault).toHaveBeenCalledWith(PADDLE.id, false))
    })

    it("says why the flag could not be changed", async () => {
      mockSetDefault.mockRejectedValue(new Error("That item is no longer yours."))

      const { findByTestId, findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`default-pack-${TENT.id}`))

      expect(await findByText("That item is no longer yours.")).toBeTruthy()
      expect(await findByTestId(`default-pack-${TENT.id}`)).not.toBeDisabled()
    })
  })

  describe("deleting gear", () => {
    it("asks before deleting", async () => {
      mockDelete.mockResolvedValue(undefined)

      const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
      await fireEvent.press(await findByTestId(`delete-${TENT.id}`))

      expect(mockDelete).not.toHaveBeenCalled()
      confirmAlert("Delete")
      await waitFor(() => expect(mockDelete).toHaveBeenCalledWith(TENT.id))
    })
  })
})

// M9c WP7 tier 3. This screen shipped with no offline handling at all: a failed
// fetch set an error string, even though `cached_gear` already existed and the
// Items screen was already reading it. "Did I pack the spare paddle" is asked at
// the put-in, which is exactly where there is no signal.
describe("GearScreen — offline", () => {
  const CACHED = [
    { id: PADDLE.id, name: "Werner Camano", status: "owned", categoryName: "Paddling", defaultPack: true },
    { id: TENT.id, name: "Hilleberg Soulo", status: "owned", categoryName: "Camping", defaultPack: false },
  ]

  it("falls back to the cached closet instead of an error", async () => {
    mockGetItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadGearCache.mockResolvedValue(CACHED)

    const { findByText, queryByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Werner Camano")).toBeTruthy()
    expect(queryByText("Could not reach the server.")).toBeNull()
  })

  it("says the closet is cached, and how old it is", async () => {
    mockGetItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadGearCache.mockResolvedValue(CACHED)

    const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText(/Can't reach the server\./)).toBeTruthy()
    expect(await findByText(/Last synced 2 days ago/)).toBeTruthy()
  })

  // The category grouping and the default-pack flag are why the cache grew two
  // columns at schema v9 — without them every item rendered as unfiled and
  // not-default, and for default-pack that misstates what the next trip packs.
  it("keeps the category grouping and the default-pack flag offline", async () => {
    mockGetItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadGearCache.mockResolvedValue(CACHED)

    const { findByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByTestId("section-Paddling")).toBeTruthy()
    expect(await findByTestId("section-Camping")).toBeTruthy()
    expect(await findByTestId(`default-pack-${PADDLE.id}`)).toBeTruthy()
  })

  it("disables every mutation while the closet is cached", async () => {
    mockGetItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadGearCache.mockResolvedValue(CACHED)

    const { findByText, getByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Werner Camano")

    // Adding, deleting and toggling default-pack all need a connection; a
    // control that looks live and then fails is worse than one that is plainly
    // unavailable.
    await fireEvent.press(getByTestId(`default-pack-${PADDLE.id}`))
    expect(mockSetDefault).not.toHaveBeenCalled()

    await fireEvent.press(getByTestId(`delete-${PADDLE.id}`))
    expect(Alert.alert).not.toHaveBeenCalled()
  })

  // Swallowing the press was not enough: every control still looked live, so
  // the paddler tapped and nothing happened, with no sign why. They now say
  // they are unavailable, which the notice above them explains.
  it("shows the mutation controls as disabled, not merely inert", async () => {
    mockGetItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadGearCache.mockResolvedValue(CACHED)

    const { findByText, getByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Werner Camano")

    expect(getByTestId("gear-add-open")).toBeDisabled()
    expect(getByTestId(`delete-${PADDLE.id}`)).toBeDisabled()
    expect(getByTestId(`default-pack-${PADDLE.id}`)).toBeDisabled()
  })

  // Found on a device: the closet loaded live, then airplane mode went on, and
  // "Add gear" still opened a form that could only fail. Loading from the cache
  // was the only thing that disabled the controls, so a screen opened with
  // signal stayed "online" however long the signal had been gone.
  it("disables mutations when the device drops offline after a live load", async () => {
    mockUseIsOffline.mockReturnValue(true)

    const { findByText, getByTestId } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Werner Camano")

    expect(getByTestId("gear-add-open")).toBeDisabled()
    expect(getByTestId(`delete-${PADDLE.id}`)).toBeDisabled()
    expect(getByTestId(`default-pack-${PADDLE.id}`)).toBeDisabled()
  })

  it("still surfaces the error when nothing was ever cached", async () => {
    mockGetItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadGearCache.mockResolvedValue([])

    const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })

  it("saves a successful fetch to the cache so the next offline open has it", async () => {
    const { findByText } = await render(<GearScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Werner Camano")

    await waitFor(() => expect(mockSaveGearCache).toHaveBeenCalledWith([PADDLE, TENT, UNFILED]))
  })
})
