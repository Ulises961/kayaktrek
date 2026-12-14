import { ITEM_STATUS } from "@shared/dtos/item"
import { apiDelete, apiGet, apiPatch, apiPost } from "../../api/client"
import {
  addRequirement,
  contributeItem,
  createGearType,
  createItem,
  markItemOwned,
  getGearTypes,
  getMyItems,
  removeRequirement,
  setItemGearType,
  setRequirementGearType,
  unclaimRequirement,
} from "../actions"

jest.mock("../../api/client", () => ({
  apiGet: jest.fn(),
  apiPost: jest.fn(),
  apiPatch: jest.fn(),
  apiDelete: jest.fn(),
}))

const mockApiGet = apiGet as jest.Mock
const mockApiPost = apiPost as jest.Mock
const mockApiPatch = apiPatch as jest.Mock
const mockApiDelete = apiDelete as jest.Mock

const VALID_REQUIREMENT = { id: "01958f60-0000-7000-8000-000000000040", name: "First aid kit" }
const VALID_ITEM = { id: "01958f60-0000-7000-8000-000000000050", name: "Spare paddle" }

beforeEach(() => {
  mockApiGet.mockReset()
  mockApiPost.mockReset()
  mockApiPatch.mockReset()
  mockApiDelete.mockReset()
})

describe("getMyItems", () => {
  it("hits GET /api/item/all", async () => {
    mockApiGet.mockResolvedValue([VALID_ITEM])
    const items = await getMyItems()
    expect(mockApiGet).toHaveBeenCalledWith("/api/item/all")
    expect(items).toHaveLength(1)
  })

  it("throws at the Zod boundary when an item is missing a required field", async () => {
    mockApiGet.mockResolvedValue([{ id: "x" }])
    await expect(getMyItems()).rejects.toThrow()
  })
})

describe("addRequirement", () => {
  it("posts to /api/inventory/<id>/requirements with name and category", async () => {
    mockApiPost.mockResolvedValue(VALID_REQUIREMENT)
    await addRequirement("inv-1", { name: "First aid kit", category: "Safety" })
    expect(mockApiPost).toHaveBeenCalledWith("/api/inventory/inv-1/requirements", {
      name: "First aid kit",
      category: "Safety",
    })
  })

  it("propagates a thrown error unchanged", async () => {
    mockApiPost.mockRejectedValue(new Error("Network request failed"))
    await expect(addRequirement("inv-1", { name: "x" })).rejects.toThrow(
      "Network request failed",
    )
  })
})

describe("removeRequirement", () => {
  it("deletes /api/inventory/<id>/requirements/<reqId>", async () => {
    mockApiDelete.mockResolvedValue(undefined)
    await removeRequirement("inv-1", "req-1")
    expect(mockApiDelete).toHaveBeenCalledWith("/api/inventory/inv-1/requirements/req-1")
  })
})

describe("contributeItem", () => {
  it("posts the itemId to the contribute endpoint", async () => {
    mockApiPost.mockResolvedValue(VALID_REQUIREMENT)
    await contributeItem("inv-1", "req-1", "item-1")
    expect(mockApiPost).toHaveBeenCalledWith(
      "/api/inventory/inv-1/requirements/req-1/contribute",
      { itemId: "item-1" },
    )
  })

  it("propagates a thrown 400 (item can't cover this requirement) error unchanged", async () => {
    mockApiPost.mockRejectedValue(new Error("itemId is required"))
    await expect(contributeItem("inv-1", "req-1", "")).rejects.toThrow("itemId is required")
  })
})

const PADDLE = {
  id: "01958f60-0000-7000-8000-000000000060",
  slug: "paddle",
  name: "Paddle",
  nature: "shareable",
}

describe("getGearTypes", () => {
  it("reads GET /api/gear-types through the gear type schema", async () => {
    mockApiGet.mockResolvedValue([PADDLE])
    expect(await getGearTypes()).toEqual([PADDLE])
    expect(mockApiGet).toHaveBeenCalledWith("/api/gear-types")
  })

  it("throws at the Zod boundary on a type with no nature", async () => {
    mockApiGet.mockResolvedValue([{ slug: "paddle", name: "Paddle" }])
    await expect(getGearTypes()).rejects.toThrow()
  })
})

describe("createGearType", () => {
  it("posts the name and nature and returns the type the server answers with", async () => {
    mockApiPost.mockResolvedValue(PADDLE)
    expect(await createGearType({ name: "Paddle", nature: "shareable" })).toEqual(PADDLE)
    expect(mockApiPost).toHaveBeenCalledWith("/api/gear-types/create", {
      name: "Paddle",
      nature: "shareable",
    })
  })

  it("propagates the server's refusal unchanged", async () => {
    mockApiPost.mockRejectedValue(new Error("A gear type needs a name"))
    await expect(createGearType({ name: "", nature: "shareable" })).rejects.toThrow(
      "A gear type needs a name",
    )
  })
})

describe("setItemGearType", () => {
  it("patches the item's gearTypeId", async () => {
    mockApiPatch.mockResolvedValue(undefined)
    await setItemGearType("item-1", PADDLE.id)
    expect(mockApiPatch).toHaveBeenCalledWith("/api/item/item-1", { gearTypeId: PADDLE.id })
  })

  it("sends null to clear it", async () => {
    mockApiPatch.mockResolvedValue(undefined)
    await setItemGearType("item-1", null)
    expect(mockApiPatch).toHaveBeenCalledWith("/api/item/item-1", { gearTypeId: null })
  })

  it("propagates a thrown error unchanged", async () => {
    mockApiPatch.mockRejectedValue(new Error("Unknown gear type"))
    await expect(setItemGearType("item-1", "nope")).rejects.toThrow("Unknown gear type")
  })
})

describe("gear type on create", () => {
  it("sends the type with a new item", async () => {
    mockApiPost.mockResolvedValue(undefined)
    await createItem({ name: "Werner paddle", gearTypeId: PADDLE.id })
    expect(mockApiPost).toHaveBeenCalledWith("/api/item/create", {
      name: "Werner paddle",
      categoryId: null,
      gearTypeId: PADDLE.id,
      status: null,
    })
  })

  it("sends the type with a new requirement", async () => {
    mockApiPost.mockResolvedValue(VALID_REQUIREMENT)
    await addRequirement("inv-1", { name: "Second spare", gearTypeId: PADDLE.id })
    expect(mockApiPost).toHaveBeenCalledWith("/api/inventory/inv-1/requirements", {
      name: "Second spare",
      category: undefined,
      gearTypeId: PADDLE.id,
    })
  })
})

describe("unclaimRequirement", () => {
  it("deletes the contribute endpoint to withdraw", async () => {
    mockApiDelete.mockResolvedValue(undefined)
    await unclaimRequirement("inv-1", "req-1")
    expect(mockApiDelete).toHaveBeenCalledWith(
      "/api/inventory/inv-1/requirements/req-1/contribute",
    )
  })
})

describe("markItemOwned", () => {
  it("promotes the item to owned", async () => {
    await markItemOwned("item-1")

    expect(mockApiPatch).toHaveBeenCalledWith("/api/item/item-1", { status: ITEM_STATUS.OWNED })
  })
})

describe("setRequirementGearType", () => {
  it("patches the requirement with the type and returns it as the server holds it", async () => {
    mockApiPatch.mockResolvedValue(VALID_REQUIREMENT)

    await expect(setRequirementGearType("inv-1", "req-1", "type-tow")).resolves.toMatchObject(VALID_REQUIREMENT)
    expect(mockApiPatch).toHaveBeenCalledWith("/api/inventory/inv-1/requirements/req-1", { gearTypeId: "type-tow" })
  })

  it("passes on the server's refusal", async () => {
    mockApiPatch.mockRejectedValue(new Error("Group tow line already has a gear type"))

    await expect(setRequirementGearType("inv-1", "req-1", "type-tow")).rejects.toThrow("already has a gear type")
  })

  it("throws at the Zod boundary on a requirement without its name", async () => {
    mockApiPatch.mockResolvedValue({ id: "x" })

    await expect(setRequirementGearType("inv-1", "req-1", "type-tow")).rejects.toThrow()
  })
})
