import { describe, it, expect, vi, beforeEach } from "vitest"
import { createGearType } from "../gear-type-actions"
import { GEAR_NATURE } from "@/lib/dtos/gear-type"

vi.mock("@/lib/api/client", () => ({
  apiPost: vi.fn(),
  isRedirectError: vi.fn().mockReturnValue(false),
}))

import { apiPost } from "@/lib/api/client"

const POST = apiPost as ReturnType<typeof vi.fn>

const throwBag = {
  id: "01900000-0000-7000-8000-0000000000e1",
  slug: "throw_bag",
  name: "Throw bag",
  nature: GEAR_NATURE.SHAREABLE,
  category: null,
}

describe("createGearType", () => {
  beforeEach(() => vi.clearAllMocks())

  it("posts the name and nature and returns the type the server answers with", async () => {
    POST.mockResolvedValue(throwBag)
    const result = await createGearType({ name: "Throw bag", nature: GEAR_NATURE.SHAREABLE })
    expect(POST).toHaveBeenCalledWith("/api/gear-types/create", {
      name: "Throw bag",
      nature: GEAR_NATURE.SHAREABLE,
    })
    expect(result).toEqual({ success: true, gearType: throwBag })
  })

  it("returns the existing type unchanged when the name already names one", async () => {
    // The server answers 200 with the type it already holds, keeping its own nature.
    const pfd = {
      ...throwBag,
      slug: "pfd",
      name: "PFD (buoyancy aid)",
      nature: GEAR_NATURE.PERSONAL,
    }
    POST.mockResolvedValue(pfd)
    const result = await createGearType({
      name: "pfd (Buoyancy Aid)",
      nature: GEAR_NATURE.SHAREABLE,
    })
    expect(result).toEqual({ success: true, gearType: pfd })
  })

  it("passes the server's refusal through as the error", async () => {
    POST.mockRejectedValue(new Error("A gear type's name contains invalid characters"))
    const result = await createGearType({ name: "<b>", nature: GEAR_NATURE.SHAREABLE })
    expect(result).toEqual({
      success: false,
      error: "A gear type's name contains invalid characters",
    })
  })

  it("fails with a generic message when what is thrown is not an Error", async () => {
    POST.mockRejectedValue("boom")
    const result = await createGearType({ name: "Throw bag", nature: GEAR_NATURE.SHAREABLE })
    expect(result).toEqual({ success: false, error: "Failed to create the gear type." })
  })

  it("fails rather than trusting a response that is not a gear type", async () => {
    POST.mockResolvedValue({ name: "Throw bag" })
    const result = await createGearType({ name: "Throw bag", nature: GEAR_NATURE.SHAREABLE })
    expect(result.success).toBe(false)
  })
})
