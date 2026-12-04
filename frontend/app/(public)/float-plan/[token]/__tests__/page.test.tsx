import { describe, it, expect, vi, afterEach } from "vitest"

const { clientIdentityHeaders } = vi.hoisted(() => ({ clientIdentityHeaders: vi.fn() }))
vi.mock("@/lib/auth/client-identity", () => ({ clientIdentityHeaders }))

import PublicFloatPlanPage, { metadata } from "../page"

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("PublicFloatPlanPage metadata", () => {
  it("is not indexed — unlisted-by-design, not unlisted-by-hope", () => {
    expect(metadata.robots).toEqual({ index: false, follow: false })
  })
})

describe("PublicFloatPlanPage fetch", () => {
  it("names the viewer, so one visitor cannot use up a shore contact's rate limit", async () => {
    clientIdentityHeaders.mockResolvedValue({ "X-Client-IP": "203.0.113.7" })
    const fetchMock = vi.fn().mockResolvedValue({ ok: false })
    vi.stubGlobal("fetch", fetchMock)

    await PublicFloatPlanPage({ params: Promise.resolve({ token: "abc" }) })

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain("/float-plan/public/abc")
    expect(init).toEqual({ cache: "no-store", headers: { "X-Client-IP": "203.0.113.7" } })
  })
})
