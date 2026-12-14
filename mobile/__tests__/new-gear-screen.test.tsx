import { ITEM_STATUS } from "@shared/dtos/item"
import { fireEvent, render, waitFor } from "@testing-library/react-native"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"

import NewGearScreen from "../app/(app)/(drawer)/(gear)/gear/new"
import { createItem, getGearTypes, getItemCategories } from "../lib/inventory/actions"
import { useIsOffline } from "../lib/network/use-is-offline"

const mockBack = jest.fn()
jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router")
  return {
    ...actual,
    Stack: Object.assign(actual.Stack, { Screen: () => null }),
    useRouter: () => ({ back: mockBack }),
  }
})
jest.mock("../lib/inventory/actions", () => ({
  getItemCategories: jest.fn(),
  getGearTypes: jest.fn(),
  createGearType: jest.fn(),
  createItem: jest.fn(),
}))
jest.mock("../lib/network/use-is-offline", () => ({ useIsOffline: jest.fn(() => false) }))

const mockCreate = createItem as jest.Mock
const mockUseIsOffline = useIsOffline as jest.Mock

const PADDLING = { id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4b01", slug: "paddling", name: "Paddling" }
const CAMPING = { id: "0199a1b2-c3d4-7e5f-8a9b-0c1d2e3f4b02", slug: "camping", name: "Camping" }
const DRYSUIT_TYPE = { id: "type-drysuit", slug: "drysuit", name: "Drysuit", nature: "personal" }

beforeEach(() => {
  jest.clearAllMocks()
  ;(getItemCategories as jest.Mock).mockResolvedValue([PADDLING, CAMPING])
  ;(getGearTypes as jest.Mock).mockResolvedValue([DRYSUIT_TYPE])
  mockUseIsOffline.mockReturnValue(false)
})

// Adding gear is its own screen (M45): a form is a screen with its submit pinned at the
// foot, not a card that expands inside the closet.
describe("NewGearScreen", () => {
  it("creates an item with the chosen category and goes back to the closet", async () => {
    mockCreate.mockResolvedValue(undefined)

    const { findByTestId, getByTestId } = await render(<NewGearScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.changeText(getByTestId("gear-name"), "Hammock")
    await fireEvent.press(await findByTestId(`gear-category-${CAMPING.slug}`))
    await fireEvent.press(getByTestId("gear-add-submit"))

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith({
        name: "Hammock",
        categoryId: CAMPING.id,
        gearTypeId: null,
        status: ITEM_STATUS.OWNED,
      }),
    )
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it("adds gear of a chosen type, leaving its category to the type", async () => {
    mockCreate.mockResolvedValue(undefined)

    const { findByTestId, getByTestId, getByLabelText, getByText, queryByTestId } = await render(
      <NewGearScreen />,
      { wrapper: WithCachedSurfaces },
    )
    await findByTestId(`gear-category-${CAMPING.slug}`)
    await fireEvent.changeText(getByTestId("gear-name"), "Kokatat drysuit")
    await fireEvent.press(getByLabelText("Gear type"))
    await fireEvent.press(getByText(DRYSUIT_TYPE.name))
    // A type carries its own category, so the category chips go away.
    expect(queryByTestId(`gear-category-${CAMPING.slug}`)).toBeNull()
    await fireEvent.press(getByTestId("gear-add-submit"))

    await waitFor(() =>
      expect(mockCreate).toHaveBeenCalledWith({
        name: "Kokatat drysuit",
        categoryId: null,
        gearTypeId: DRYSUIT_TYPE.id,
        status: ITEM_STATUS.OWNED,
      }),
    )
  })

  it("will not create gear with no name", async () => {
    const { getByTestId } = await render(<NewGearScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.changeText(getByTestId("gear-name"), "   ")

    expect(getByTestId("gear-add-submit")).toBeDisabled()
    await fireEvent.press(getByTestId("gear-add-submit"))
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it("shows the server's refusal and stays on the form", async () => {
    mockCreate.mockRejectedValue(new Error("That name is too long."))

    const { findByText, getByTestId } = await render(<NewGearScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.changeText(getByTestId("gear-name"), "Hammock")
    await fireEvent.press(getByTestId("gear-add-submit"))

    expect(await findByText("That name is too long.")).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it("cannot add while offline, and says why", async () => {
    mockUseIsOffline.mockReturnValue(true)

    const { getByTestId, getByText } = await render(<NewGearScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.changeText(getByTestId("gear-name"), "Hammock")

    expect(getByTestId("gear-add-submit")).toBeDisabled()
    expect(getByText("Adding gear needs a connection.")).toBeTruthy()
  })
})
