import { fireEvent, render, waitFor } from "@testing-library/react-native"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"
import { Alert } from "react-native"

import InventoryScreen from "../app/(app)/(drawer)/(trips)/trips/[id]/(tabs)/items"
import { getSession } from "../lib/auth/session"
import {
  addRequirement,
  contributeItem,
  getGearTypes,
  getItemCategories,
  getMyItems,
  removeRequirement,
  unclaimRequirement,
} from "../lib/inventory/actions"
import {
  addPackingItem,
  getPackingItems,
  removePackingItem,
  togglePackingItem,
} from "../lib/inventory/personal-packing-actions"
import { getTrip } from "../lib/trips/actions"
import { loadGearCache } from "../lib/db/gear-cache"
import { loadKitCache, saveKitCache } from "../lib/db/kit-cache"
import { loadRequirementsCache } from "../lib/db/requirements-cache"
import {
  queueContribution,
  queuePackingAdd,
  queuePackingRemove,
  queuePackingToggle,
} from "../lib/inventory/offline-inventory"
import { useIsOffline } from "../lib/network/use-is-offline"

// Extends jest.setup.ts's global Stack.Screen stub rather than replacing the module —
// this screen also needs useLocalSearchParams, which no other screen test has needed
// yet (M9b's map/float-plan screens have no tests, per the conventions doc's M9b entry).
jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router")
  return {
    ...actual,
    Stack: Object.assign(actual.Stack, { Screen: () => null }),
    useLocalSearchParams: () => ({ id: "trip-1" }),
    useIsFocused: () => true,
  }
})
jest.mock("../lib/trips/actions", () => ({
  getTrip: jest.fn(),
}))
jest.mock("../lib/inventory/actions", () => ({
  getItemCategories: jest.fn(),
  getGearTypes: jest.fn(),
  createGearType: jest.fn(),
  getMyItems: jest.fn(),
  addRequirement: jest.fn(),
  removeRequirement: jest.fn(),
  contributeItem: jest.fn(),
  unclaimRequirement: jest.fn(),
}))
jest.mock("../lib/inventory/personal-packing-actions", () => ({
  getPackingItems: jest.fn(),
  addPackingItem: jest.fn(),
  togglePackingItem: jest.fn(),
  removePackingItem: jest.fn(),
}))
jest.mock("../lib/auth/session", () => ({
  getSession: jest.fn(),
}))
// The save* mocks must RESOLVE, not return undefined: the real functions are
// async and both useLiveCache and the screen call `.catch()` on what they
// return. A bare jest.fn() returns undefined, so `.catch` throws a TypeError
// inside the fetch path and the screen silently takes its offline branch —
// a mock faithful enough to typecheck but not to behave.
jest.mock("../lib/db/requirements-cache", () => ({
  loadRequirementsCache: jest.fn(),
  saveRequirementsCache: jest.fn(() => Promise.resolve()),
}))
jest.mock("../lib/db/gear-cache", () => ({
  loadGearCache: jest.fn(),
  saveGearCache: jest.fn(() => Promise.resolve()),
}))
jest.mock("../lib/db/kit-cache", () => ({
  loadKitCache: jest.fn(),
  saveKitCache: jest.fn(() => Promise.resolve()),
}))

// M9c WP7: every offline branch below now reads how old its cache is. The real
// lookup needs a database; the age itself is asserted as a relative offset so
// the expectation can't rot into an absolute date as the suite gets older.
jest.mock("../lib/network/use-is-offline", () => ({ useIsOffline: jest.fn(() => false) }))
jest.mock("../lib/inventory/offline-inventory", () => ({
  queuePackingToggle: jest.fn(async () => undefined),
  queuePackingAdd: jest.fn(async () => "entry-new"),
  queuePackingRemove: jest.fn(async () => undefined),
  queueContribution: jest.fn(async () => "mutation-1"),
}))
jest.mock("../lib/db/cache-freshness", () => ({
  ...jest.requireActual("../lib/db/cache-freshness"),
  readCachedAt: jest.fn(async () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()),
}))

const mockGetTrip = getTrip as jest.Mock
const mockGetMyItems = getMyItems as jest.Mock
const mockGetItemCategories = getItemCategories as jest.Mock
const mockGetGearTypes = getGearTypes as jest.Mock
const mockAddRequirement = addRequirement as jest.Mock
const mockRemoveRequirement = removeRequirement as jest.Mock
const mockContributeItem = contributeItem as jest.Mock
const mockUnclaimRequirement = unclaimRequirement as jest.Mock
const mockGetPackingItems = getPackingItems as jest.Mock
const mockAddPackingItem = addPackingItem as jest.Mock
const mockTogglePackingItem = togglePackingItem as jest.Mock
const mockRemovePackingItem = removePackingItem as jest.Mock
const mockGetSession = getSession as jest.Mock
const mockLoadRequirementsCache = loadRequirementsCache as jest.Mock
const mockLoadGearCache = loadGearCache as jest.Mock
const mockLoadKitCache = loadKitCache as jest.Mock
const mockUseIsOffline = useIsOffline as jest.Mock
const mockSaveKitCache = saveKitCache as jest.Mock
const mockQueuePackingToggle = queuePackingToggle as jest.Mock
const mockQueuePackingAdd = queuePackingAdd as jest.Mock
const mockQueuePackingRemove = queuePackingRemove as jest.Mock
const mockQueueContribution = queueContribution as jest.Mock

const PADDLE = { id: "type-paddle", slug: "paddle", name: "Paddle", nature: "shareable" }
const TOW_LINE = { id: "type-tow", slug: "tow_line", name: "Tow line", nature: "shareable" }
const PFD = { id: "type-pfd", slug: "pfd", name: "PFD (buoyancy aid)", nature: "personal" }

const ME = { userId: "me-id", email: "me@example.com" }
const MY_ITEM = { id: "item-1", name: "Spare paddle", status: "owned" }

const NEEDED_REQUIREMENT = {
  id: "req-1",
  name: "First aid kit",
  status: "needed",
  proposedBy: { id: "member-me", user: { id: ME.userId, username: "me" } },
  contributions: [],
}
const COVERED_BY_ME = {
  id: "req-2",
  name: "Spare paddle",
  status: "covered",
  proposedBy: { id: "member-other", user: { id: "other-id", username: "ada" } },
  contributions: [
    {
      id: "contrib-1",
      member: { id: "member-me", user: { id: ME.userId, username: "me" } },
      item: { id: "item-1", name: "Spare paddle" },
    },
  ],
}

// Remove confirms via Alert.alert (M9k) — simulate the user tapping the non-Cancel
// button, same as real usage.
jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
  const confirmButton = buttons?.find((button) => button.text !== "Cancel")
  confirmButton?.onPress?.()
})

beforeEach(() => {
  mockGetTrip.mockReset()
  mockGetMyItems.mockReset()
  mockAddRequirement.mockReset()
  mockRemoveRequirement.mockReset()
  mockContributeItem.mockReset()
  mockUnclaimRequirement.mockReset()
  mockGetPackingItems.mockReset()
  mockAddPackingItem.mockReset()
  mockTogglePackingItem.mockReset()
  mockRemovePackingItem.mockReset()
  mockGetSession.mockReset()
  mockGetSession.mockResolvedValue(ME)
  mockGetMyItems.mockResolvedValue([MY_ITEM])
  mockGetItemCategories.mockReset().mockResolvedValue([])
  mockGetGearTypes.mockReset().mockResolvedValue([])
  ;(Alert.alert as jest.Mock).mockClear()
  mockGetPackingItems.mockResolvedValue([])
  mockLoadRequirementsCache.mockReset().mockResolvedValue([])
  mockLoadGearCache.mockReset().mockResolvedValue([])
  mockLoadKitCache.mockReset().mockResolvedValue([])
  mockSaveKitCache.mockClear()
  mockQueuePackingToggle.mockClear()
  mockQueuePackingAdd.mockClear()
  mockQueuePackingRemove.mockClear()
  mockQueueContribution.mockClear()
  mockUseIsOffline.mockReturnValue(false)
})

// Same bug the Gear screen had: only loading from the cache disabled the
// controls, so a screen opened with signal kept every action live after the
// device lost it, and each one could only fail.
describe("InventoryScreen — device drops offline after a live load", () => {
  beforeEach(() => {
    mockUseIsOffline.mockReturnValue(true)
  })

  // M9d WP6: covering a slot works offline (queued); changing the list itself and
  // withdrawing — which needs the server's record of who brings what — still wait.
  it("keeps Cover working and disables the rest of Group", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [NEEDED_REQUIREMENT, COVERED_BY_ME] },
    })
    // The spare paddle already covers req-2, so the first aid kit is the one on offer.
    mockGetMyItems.mockResolvedValue([MY_ITEM, { id: "item-2", name: "First aid kit", status: "owned" }])

    const { findByText, getByText, getByPlaceholderText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Bring my First aid kit")

    expect(getByText("Add")).toBeDisabled()
    expect(getByPlaceholderText("Add a requirement").props.editable).toBe(false)
    expect(getByText("Remove")).toBeDisabled()
    expect(getByText("Withdraw")).toBeDisabled()
    expect(getByText("Bring my First aid kit")).not.toBeDisabled()
  })

  it("queues covering a slot with an item, and shows it as not sent", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [NEEDED_REQUIREMENT] },
    })
    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await findByText("First aid kit")

    await fireEvent.press(getByText("Bring my Spare paddle"))

    expect(mockQueueContribution).toHaveBeenCalledWith("trip-1", "req-1", "item-1")
    expect(mockContributeItem).not.toHaveBeenCalled()
  })

  // M9d WP6: "did I pack the spare paddle" is asked at the put-in, with no signal.
  it("packs an item offline, queued, and shows it packed at once", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockResolvedValue([
      { id: "entry-1", item: { id: "item-2", name: "Bilge pump" }, checked: false },
    ])

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))
    await findByText("Bilge pump")
    await fireEvent.press(getByText("Pack"))

    expect(mockQueuePackingToggle).toHaveBeenCalledWith("entry-1", true)
    expect(mockTogglePackingItem).not.toHaveBeenCalled()
    expect(await findByText("Packed")).toBeTruthy()
    // Remembered for the next time the screen opens offline.
    expect(mockSaveKitCache).toHaveBeenCalledWith("trip-1", [
      expect.objectContaining({ id: "entry-1", checked: true }),
    ])
  })

  it("adds gear to the kit offline under the id the phone chose", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockQueuePackingAdd.mockResolvedValue("entry-new")

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))
    await fireEvent.press(await findByText("Add Spare paddle"))

    expect(mockQueuePackingAdd).toHaveBeenCalledWith("trip-1", "item-1")
    expect(await findByText("To pack")).toBeTruthy()
  })

  it("removes an item from the kit offline", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockResolvedValue([
      { id: "entry-1", item: { id: "item-2", name: "Bilge pump" }, checked: false },
    ])

    const { findByText, getByText, queryByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))
    await findByText("Bilge pump")
    await fireEvent.press(getByText("Remove"))

    expect(mockQueuePackingRemove).toHaveBeenCalledWith("entry-1")
    await waitFor(() => expect(queryByText("Bilge pump")).toBeNull())
  })

  // The notice is about the data, not the signal: what is on screen here was
  // fetched live, so claiming it is "your last synced" copy would misreport it.
  // Connectivity itself is the app-wide banner's job.
  it("does not claim live data came from the cache", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [NEEDED_REQUIREMENT] },
    })

    const { findByText, queryByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await findByText("First aid kit")

    expect(queryByText(/Last synced/)).toBeNull()
  })
})

describe("InventoryScreen — group requirements", () => {
  it("shows a needed requirement with a Remove button for its own proposer", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [NEEDED_REQUIREMENT] },
    })

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("First aid kit")).toBeTruthy()
    expect(getByText("Needed")).toBeTruthy()
    expect(getByText("Remove")).toBeTruthy()
  })

  it("removing a requirement calls removeRequirement and drops it from the list", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [NEEDED_REQUIREMENT] },
    })
    mockRemoveRequirement.mockResolvedValue(undefined)

    const { findByText, getByText, queryByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await findByText("First aid kit")

    await fireEvent.press(getByText("Remove"))

    expect(Alert.alert).toHaveBeenCalledWith(
      "Remove this requirement?",
      expect.any(String),
      expect.any(Array),
    )
    await waitFor(() => {
      expect(mockRemoveRequirement).toHaveBeenCalledWith("inv-1", "req-1")
    })
    await waitFor(() => {
      expect(queryByText("First aid kit")).toBeNull()
    })
  })

  it("covers a requirement with the one item that can fill it in a tap", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [NEEDED_REQUIREMENT] },
    })
    mockContributeItem.mockResolvedValue({ ...NEEDED_REQUIREMENT, status: "covered" })

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await findByText("First aid kit")

    await fireEvent.press(getByText("Bring my Spare paddle"))

    await waitFor(() => {
      expect(mockContributeItem).toHaveBeenCalledWith("inv-1", "req-1", "item-1")
    })
    expect(await findByText("Covered")).toBeTruthy()
  })

  describe("gear types", () => {
    const werner = { id: "item-w", name: "Werner paddle", status: "owned", gearType: PADDLE }
    const splitPaddle = { id: "item-s", name: "Split paddle", status: "owned", gearType: PADDLE }
    const suggestedPaddle = { id: "item-c", name: "Carbon paddle", status: "suggested", gearType: PADDLE }
    const towLine = { id: "item-t", name: "My tow line", status: "owned", gearType: TOW_LINE }
    const pfd = { id: "item-p", name: "Old PFD", status: "owned", gearType: PFD }
    const SPARE = {
      id: "req-spare",
      name: "Spare paddle (split)",
      status: "needed",
      gearType: PADDLE,
      proposedBy: { id: "member-other", user: { id: "other-id", username: "ada" } },
      contributions: [],
    }

    beforeEach(() => {
      mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [SPARE] } })
      mockContributeItem.mockResolvedValue({ ...SPARE, status: "covered" })
    })

    it("lists only the owned items of the requirement's type", async () => {
      mockGetMyItems.mockResolvedValue([werner, splitPaddle, suggestedPaddle, towLine, pfd])
      const { findByText, getByText, queryByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await findByText("Spare paddle (split)")

      await fireEvent.press(getByText("Cover"))

      expect(getByText("Werner paddle")).toBeTruthy()
      expect(getByText("Split paddle")).toBeTruthy()
      expect(queryByText("Carbon paddle")).toBeNull()
      expect(queryByText("My tow line")).toBeNull()
      expect(queryByText("Old PFD")).toBeNull()

      // A second paddle goes straight through: the paddler still has one of their own.
      await fireEvent.press(getByText("Split paddle"))
      await waitFor(() => expect(mockContributeItem).toHaveBeenCalledWith("inv-1", "req-spare", "item-s"))
      expect(Alert.alert).not.toHaveBeenCalledWith("Lend your Split paddle to the group?", expect.anything(), expect.anything())
    })

    it("says the paddler has none of the type, and where to add one", async () => {
      mockGetMyItems.mockResolvedValue([towLine, pfd])
      const { findByText, getByText, queryByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })

      expect(await findByText("You have no paddle to bring.")).toBeTruthy()
      expect(getByText("Add one in Gear")).toBeTruthy()
      expect(queryByText("Cover")).toBeNull()
    })

    it("asks first before lending the paddler's only item of its type", async () => {
      mockGetMyItems.mockResolvedValue([werner, towLine])
      const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
      await findByText("Spare paddle (split)")

      await fireEvent.press(getByText("Bring my Werner paddle"))

      expect(Alert.alert).toHaveBeenCalledWith(
        "Lend your Werner paddle to the group?",
        "It is the only paddle you own.",
        expect.any(Array),
      )
      // The Alert spy answers yes, which brings it.
      await waitFor(() => expect(mockContributeItem).toHaveBeenCalledWith("inv-1", "req-spare", "item-w"))
    })

    it("asks first before lending an item on the paddler's own kit, and leaves it on cancel", async () => {
      mockGetMyItems.mockResolvedValue([werner, splitPaddle])
      mockGetPackingItems.mockResolvedValue([{ id: "entry-1", item: { id: "item-w", name: "Werner paddle" }, checked: false }])
      ;(Alert.alert as jest.Mock).mockImplementationOnce((_title, _message, buttons) => {
        buttons?.find((button: { text: string }) => button.text === "Cancel")?.onPress?.()
      })
      const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
      await findByText("Spare paddle (split)")
      await waitFor(() => expect(mockGetPackingItems).toHaveBeenCalled())

      await fireEvent.press(getByText("Cover"))
      await fireEvent.press(getByText("Werner paddle"))

      expect(Alert.alert).toHaveBeenCalledWith(
        "Lend your Werner paddle to the group?",
        "It is on your own kit for this trip.",
        expect.any(Array),
      )
      expect(mockContributeItem).not.toHaveBeenCalled()
    })

    it("offers the cached gear of the requirement's type offline", async () => {
      mockGetTrip.mockRejectedValue(new Error("Could not reach the server."))
      mockGetMyItems.mockRejectedValue(new Error("Could not reach the server."))
      mockLoadRequirementsCache.mockResolvedValue([
        { id: "req-spare", name: "Spare paddle (split)", status: "needed", category: null, gearType: PADDLE },
      ])
      mockLoadGearCache.mockResolvedValue([
        { id: "item-w", name: "Werner paddle", status: "owned", categoryName: null, defaultPack: false, gearType: PADDLE },
        { id: "item-s", name: "Split paddle", status: "owned", categoryName: null, defaultPack: false, gearType: PADDLE },
        { id: "item-t", name: "My tow line", status: "owned", categoryName: null, defaultPack: false, gearType: TOW_LINE },
      ])
      const { findByText, getByText, queryByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await findByText("Spare paddle (split)")

      await fireEvent.press(getByText("Cover"))
      expect(getByText("Werner paddle")).toBeTruthy()
      expect(queryByText("My tow line")).toBeNull()

      await fireEvent.press(getByText("Split paddle"))
      expect(mockQueueContribution).toHaveBeenCalledWith("trip-1", "req-spare", "item-s")
    })

    it("adds a requirement with a shareable type, leaving the category to the type", async () => {
      mockGetGearTypes.mockResolvedValue([PADDLE, TOW_LINE, PFD])
      mockGetItemCategories.mockResolvedValue([{ slug: "gear", name: "Gear" }])
      mockAddRequirement.mockResolvedValue({ id: "req-new", name: "Second spare", gearType: PADDLE })
      const { findByText, getByText, getByLabelText, getByPlaceholderText, queryByText } = await render(
        <InventoryScreen />,
        { wrapper: WithCachedSurfaces },
      )
      await findByText("Spare paddle (split)")

      await fireEvent.changeText(getByPlaceholderText("Add a requirement"), "Second spare")
      await fireEvent.press(getByLabelText("Requirement type"))
      expect(queryByText("PFD (buoyancy aid)")).toBeNull()
      await fireEvent.press(getByText("Paddle"))
      // The type carries its own category, so the category chips go away.
      expect(queryByText("Gear")).toBeNull()
      await fireEvent.press(getByText("Add"))

      await waitFor(() =>
        expect(mockAddRequirement).toHaveBeenCalledWith("inv-1", {
          name: "Second spare",
          category: undefined,
          gearTypeId: PADDLE.id,
        }),
      )
      expect(getByText("Choose a type")).toBeTruthy()
    })
  })

  it("shows Withdraw instead of Cover when the caller already contributed", async () => {
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      inventory: { id: "inv-1", requirements: [COVERED_BY_ME] },
    })

    const { findByText, queryByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Withdraw")).toBeTruthy()
    expect(queryByText("Cover")).toBeNull()
  })

  it("falls back to the cached requirements, with only Cover working offline", async () => {
    mockGetTrip.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadRequirementsCache.mockResolvedValue([{ id: "req-1", name: "First aid kit", status: "needed" }])

    const { findByText, getByText, getByPlaceholderText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("First aid kit")).toBeTruthy()
    expect(getByText(/Can't reach the server\./)).toBeTruthy()
    expect(getByText(/Last synced 2 days ago/)).toBeTruthy()
    expect(getByText("Add")).toBeDisabled()
    expect(getByText("Bring my Spare paddle")).not.toBeDisabled()
    expect(getByPlaceholderText("Add a requirement").props.editable).toBe(false)
  })

  it("shows the generic error when the fetch fails and nothing is cached", async () => {
    mockGetTrip.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadRequirementsCache.mockResolvedValue([])

    const { findByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })

  describe("categories", () => {
    const CATEGORIES = [
      { slug: "gear", name: "Gear" },
      { slug: "first_aid", name: "First Aid" },
    ]

    it("groups the checklist under each category's name, with the rest under Uncategorised", async () => {
      mockGetItemCategories.mockResolvedValue(CATEGORIES)
      mockGetTrip.mockResolvedValue({
        id: "trip-1",
        inventory: {
          id: "inv-1",
          requirements: [
            { ...NEEDED_REQUIREMENT, category: "first_aid" },
            { ...COVERED_BY_ME, category: "gear" },
            { ...NEEDED_REQUIREMENT, id: "req-3", name: "Tent", category: null },
          ],
        },
      })

      const { findByText, getAllByTestId } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })

      expect(await findByText("Tent")).toBeTruthy()
      expect(getAllByTestId("requirement-group").map((el) => el.props.children)).toEqual([
        "First Aid",
        "Gear",
        "Uncategorised",
      ])
    })

    it("adds a requirement under the category chosen from the chips", async () => {
      mockGetItemCategories.mockResolvedValue(CATEGORIES)
      mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
      mockAddRequirement.mockResolvedValue({ id: "req-9", name: "Burn gel", status: "needed" })

      const { findByText, getByPlaceholderText, getByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await fireEvent.changeText(getByPlaceholderText("Add a requirement"), "Burn gel")
      await fireEvent.press(await findByText("First Aid"))
      await fireEvent.press(getByText("Add"))

      await waitFor(() => {
        expect(mockAddRequirement).toHaveBeenCalledWith("inv-1", {
          name: "Burn gel",
          category: "first_aid",
        })
      })
    })

    it("adds a requirement with no category when none is chosen", async () => {
      mockGetItemCategories.mockResolvedValue(CATEGORIES)
      mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
      mockAddRequirement.mockResolvedValue({ id: "req-9", name: "Flares", status: "needed" })

      const { findByText, getByPlaceholderText, getByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await findByText("First Aid")
      await fireEvent.changeText(getByPlaceholderText("Add a requirement"), "Flares")
      await fireEvent.press(getByText("Add"))

      await waitFor(() => {
        expect(mockAddRequirement).toHaveBeenCalledWith("inv-1", {
          name: "Flares",
          category: undefined,
        })
      })
    })

    it("tapping the chosen category again clears it", async () => {
      mockGetItemCategories.mockResolvedValue(CATEGORIES)
      mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
      mockAddRequirement.mockResolvedValue({ id: "req-9", name: "Flares", status: "needed" })

      const { findByText, getByPlaceholderText, getByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await fireEvent.changeText(getByPlaceholderText("Add a requirement"), "Flares")
      const chip = await findByText("Gear")
      await fireEvent.press(chip)
      await fireEvent.press(chip)
      await fireEvent.press(getByText("Add"))

      await waitFor(() => {
        expect(mockAddRequirement).toHaveBeenCalledWith("inv-1", {
          name: "Flares",
          category: undefined,
        })
      })
    })

    it("clears the chosen category after adding", async () => {
      mockGetItemCategories.mockResolvedValue(CATEGORIES)
      mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
      mockAddRequirement.mockResolvedValue({ id: "req-9", name: "Burn gel", status: "needed" })

      const { findByText, getByPlaceholderText, getByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })
      await fireEvent.changeText(getByPlaceholderText("Add a requirement"), "Burn gel")
      await fireEvent.press(await findByText("First Aid"))
      await fireEvent.press(getByText("Add"))
      await waitFor(() => expect(mockAddRequirement).toHaveBeenCalledTimes(1))
      await fireEvent.changeText(getByPlaceholderText("Add a requirement"), "Splint")
      await fireEvent.press(getByText("Add"))

      await waitFor(() => expect(mockAddRequirement).toHaveBeenCalledTimes(2))
      expect(mockAddRequirement).toHaveBeenLastCalledWith("inv-1", {
        name: "Splint",
        category: undefined,
      })
    })

    it("still shows the checklist, with no category chips, when the categories cannot be fetched", async () => {
      mockGetItemCategories.mockRejectedValue(new Error("Could not reach the server."))
      mockGetTrip.mockResolvedValue({
        id: "trip-1",
        inventory: { id: "inv-1", requirements: [{ ...NEEDED_REQUIREMENT, category: "first_aid" }] },
      })

      const { findByText, queryByText } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })

      expect(await findByText("First aid kit")).toBeTruthy()
      expect(queryByText("Gear")).toBeNull()
    })

    it("groups the cached checklist by the heading it was saved with", async () => {
      mockGetTrip.mockRejectedValue(new Error("Could not reach the server."))
      mockLoadRequirementsCache.mockResolvedValue([
        { id: "req-1", name: "First aid kit", status: "needed", category: "First Aid" },
        { id: "req-2", name: "Tent", status: "needed", category: null },
      ])

      const { findByText, getAllByTestId } = await render(<InventoryScreen />, {
        wrapper: WithCachedSurfaces,
      })

      expect(await findByText("First aid kit")).toBeTruthy()
      expect(getAllByTestId("requirement-group").map((el) => el.props.children)).toEqual([
        "First Aid",
        "Uncategorised",
      ])
    })
  })
})

describe("InventoryScreen — my kit", () => {
  // The kit reads the way the Group checklist does: the state is a labelled
  // badge, and the action is a separate button. It used to be carried only by
  // the item name's button variant, which said nothing a reader could name.
  it("says an unpacked item is still to pack, and packs it", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockResolvedValueOnce([
      { id: "entry-1", item: MY_ITEM, checked: false },
    ])
    mockTogglePackingItem.mockResolvedValue({ id: "entry-1", item: MY_ITEM, checked: true })

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))

    expect(await findByText("Spare paddle")).toBeTruthy()
    expect(getByText("To pack")).toBeTruthy()

    await fireEvent.press(getByText("Pack"))

    await waitFor(() => {
      expect(mockTogglePackingItem).toHaveBeenCalledWith("entry-1", true)
    })
    expect(await findByText("Packed")).toBeTruthy()
  })

  it("says a packed item is packed, and unpacks it", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockResolvedValueOnce([{ id: "entry-1", item: MY_ITEM, checked: true }])
    mockTogglePackingItem.mockResolvedValue({ id: "entry-1", item: MY_ITEM, checked: false })

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))

    expect(await findByText("Packed")).toBeTruthy()

    await fireEvent.press(getByText("Unpack"))

    await waitFor(() => {
      expect(mockTogglePackingItem).toHaveBeenCalledWith("entry-1", false)
    })
  })

  it("removing a kit entry asks for confirmation before calling removePackingItem", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockResolvedValueOnce([
      { id: "entry-1", item: MY_ITEM, checked: false },
    ])
    mockRemovePackingItem.mockResolvedValue(undefined)

    const { findByText, getByText, queryByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))
    await findByText("Spare paddle")

    await fireEvent.press(getByText("Remove"))

    expect(Alert.alert).toHaveBeenCalledWith("Remove from your kit?", undefined, expect.any(Array))
    await waitFor(() => {
      expect(mockRemovePackingItem).toHaveBeenCalledWith("entry-1")
    })
    await waitFor(() => {
      expect(queryByText("Spare paddle")).toBeNull()
    })
  })

  it("adds an owned item to the kit", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockResolvedValueOnce([])
    mockAddPackingItem.mockResolvedValue({ id: "entry-1", item: MY_ITEM, checked: false })

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))

    expect(await findByText("Add Spare paddle")).toBeTruthy()
    await fireEvent.press(getByText("Add Spare paddle"))

    await waitFor(() => {
      expect(mockAddPackingItem).toHaveBeenCalledWith("trip-1", "item-1")
    })
  })

  // The kit was fetched only when its tab was tapped, so a device that never
  // opened the tab while connected cached nothing — the lazy load made the
  // cache lazy too. Loading on mount is what gives the cache anything to hold.
  it("loads the kit on mount so it is cached even if the tab is never opened", async () => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })

    await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })

    await waitFor(() => expect(mockGetPackingItems).toHaveBeenCalledWith("trip-1"))
  })
})

describe("InventoryScreen — offline kit and gear", () => {
  beforeEach(() => {
    mockGetTrip.mockResolvedValue({ id: "trip-1", inventory: { id: "inv-1", requirements: [] } })
    mockGetPackingItems.mockRejectedValue(new Error("Could not reach the server."))
  })

  it("falls back to the cached kit, keeping the packed state", async () => {
    mockLoadKitCache.mockResolvedValue([
      { id: "entry-1", itemId: "item-1", itemName: "Spare paddle", checked: true },
    ])

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))

    expect(await findByText("Spare paddle")).toBeTruthy()
    expect(getByText("Packed")).toBeTruthy()
    expect(getByText(/Can't reach the server\./)).toBeTruthy()
    expect(getByText(/Last synced 2 days ago/)).toBeTruthy()
  })

  it("packs from the cached kit offline, queued", async () => {
    mockLoadKitCache.mockResolvedValue([
      { id: "entry-1", itemId: "item-1", itemName: "Spare paddle", checked: false },
    ])

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))
    await findByText("Spare paddle")
    await fireEvent.press(getByText("Pack"))

    expect(mockQueuePackingToggle).toHaveBeenCalledWith("entry-1", true)
    expect(mockTogglePackingItem).not.toHaveBeenCalled()
  })

  // Offline, gear still answers "what do I own that is not in this trip's kit" —
  // the spare-paddle question asked at a put-in — and adding it is queued.
  it("still lists unpacked gear from the cache, and adding it is queued", async () => {
    mockGetMyItems.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadKitCache.mockResolvedValue([])
    mockLoadGearCache.mockResolvedValue([{ id: "item-1", name: "Spare paddle", status: "owned" }])
    mockQueuePackingAdd.mockResolvedValue("entry-new")

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))
    await fireEvent.press(await findByText("Add Spare paddle"))

    expect(mockQueuePackingAdd).toHaveBeenCalledWith("trip-1", "item-1")
    expect(getByText("Spare paddle")).toBeTruthy()
  })

  it("surfaces the error when the kit fetch fails and nothing is cached", async () => {
    mockLoadKitCache.mockResolvedValue([])

    const { findByText, getByText } = await render(<InventoryScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("My kit"))

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })
})
