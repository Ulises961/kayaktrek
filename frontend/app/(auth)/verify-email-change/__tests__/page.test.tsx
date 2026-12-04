import { describe, it, expect, vi, afterEach } from "vitest"
import { render, screen } from "@testing-library/react"

const { clientIdentityHeaders } = vi.hoisted(() => ({ clientIdentityHeaders: vi.fn() }))
vi.mock("@/lib/auth/client-identity", () => ({ clientIdentityHeaders }))

import VerifyEmailChangePage from "../page"

afterEach(() => {
  vi.unstubAllGlobals()
})

async function renderPage(token?: string) {
  render(await VerifyEmailChangePage({ searchParams: Promise.resolve({ token }) }))
}

describe("VerifyEmailChangePage", () => {
  it("confirms the token as the visitor, not as our server", async () => {
    clientIdentityHeaders.mockResolvedValue({ "X-Client-IP": "203.0.113.7" })
    const fetchMock = vi.fn().mockResolvedValue({ ok: true })
    vi.stubGlobal("fetch", fetchMock)

    await renderPage("a token")

    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toContain("/auth/verify-email-change?token=a%20token")
    expect(init.headers).toEqual({ "X-Client-IP": "203.0.113.7" })
    expect(screen.getByText("Email updated")).toBeInTheDocument()
  })

  it("shows the backend's reason when the link is refused", async () => {
    clientIdentityHeaders.mockResolvedValue({})
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue({ ok: false, json: async () => ({ description: "Link expired." }) }),
    )

    await renderPage("old")

    expect(screen.getByText("Link expired.")).toBeInTheDocument()
  })

  it("asks the backend nothing without a token", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)

    await renderPage()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(screen.getByText("Missing confirmation token.")).toBeInTheDocument()
  })
})
