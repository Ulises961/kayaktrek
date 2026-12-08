import { ApiError, apiGet, apiUpload, SessionExpiredError } from "../client"
import { getAccessToken } from "../../auth/token-store"
import { refreshSession } from "../../auth/refresh"

jest.mock("../../auth/token-store", () => ({
  getAccessToken: jest.fn(),
}))
jest.mock("../../auth/refresh", () => ({
  refreshSession: jest.fn(),
}))

const mockGetAccessToken = getAccessToken as jest.Mock
const mockRefreshSession = refreshSession as jest.Mock

describe("apiGet", () => {
  beforeEach(() => {
    mockGetAccessToken.mockReset()
    mockRefreshSession.mockReset()
    globalThis.fetch = jest.fn()
  })

  it("attaches the stored access token as a Bearer header", async () => {
    mockGetAccessToken.mockResolvedValue("stored-token")
    ;(globalThis.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ ok: true }),
    })

    await apiGet("/api/trip/all")

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer stored-token" }),
      }),
    )
  })

  it("retries once after a successful refresh on 401, and succeeds", async () => {
    mockGetAccessToken.mockResolvedValue("expired-token")
    mockRefreshSession.mockResolvedValue(true)
    ;(globalThis.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ ok: true }) })

    const result = await apiGet<{ ok: boolean }>("/api/trip/all")

    expect(result).toEqual({ ok: true })
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
    expect(mockRefreshSession).toHaveBeenCalledTimes(1)
  })

  // The failure-path assertion that matters: a dead refresh must not retry forever or
  // silently return an empty/undefined result — it has to surface as something the auth
  // context can act on (SessionExpiredError -> notifySessionExpired was already called
  // inside refreshSession itself; this asserts the caller-visible half of that contract).
  it("throws SessionExpiredError, not a generic error, when refresh fails on 401", async () => {
    mockGetAccessToken.mockResolvedValue("expired-token")
    mockRefreshSession.mockResolvedValue(false)
    ;(globalThis.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({}),
    })

    await expect(apiGet("/api/trip/all")).rejects.toBeInstanceOf(SessionExpiredError)
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })

  // A transport-level failure (backend down, connection reset mid-request — Android's
  // OkHttp "unexpected end of stream" on a stale keep-alive connection is the concrete
  // case this guards) never produces a Response at all; fetch() rejects instead. Every
  // screen displays `err.message` directly (see e.g. app/.../trips/index.tsx), so the
  // raw native message would otherwise leak straight to the user.
  it("normalizes a network-transport failure into a friendly message", async () => {
    mockGetAccessToken.mockResolvedValue("stored-token")
    ;(globalThis.fetch as jest.Mock).mockRejectedValue(new TypeError("Network request failed"))

    await expect(apiGet("/api/trip/all")).rejects.toThrow(
      "Could not reach the server. Please check your connection and try again.",
    )
  })
})

describe("apiUpload", () => {
  function formWithFile(): FormData {
    const form = new FormData()
    form.append("file", { uri: "file:///cache/permit.pdf", name: "permit.pdf", type: "application/pdf" } as unknown as Blob)
    return form
  }

  beforeEach(() => {
    mockGetAccessToken.mockReset().mockResolvedValue("stored-token")
    mockRefreshSession.mockReset()
    globalThis.fetch = jest.fn()
  })

  // A multipart body names its own boundary in the Content-Type, which only the runtime can
  // write: a fixed "application/json" there makes the server read the file as a malformed
  // JSON body.
  it("posts the form with the token and without a Content-Type of its own", async () => {
    const form = formWithFile()
    ;(globalThis.fetch as jest.Mock).mockResolvedValue({ ok: true, status: 200, json: async () => ({ id: "doc-1" }) })

    const result = await apiUpload<{ id: string }>("/api/travel-document/doc-1/attachment", form)

    expect(result).toEqual({ id: "doc-1" })
    const [, init] = (globalThis.fetch as jest.Mock).mock.calls[0]
    expect(init.method).toBe("POST")
    expect(init.body).toBe(form)
    expect(init.headers.Authorization).toBe("Bearer stored-token")
    expect(init.headers).not.toHaveProperty("Content-Type")
  })

  it("sends the same form again after a successful refresh on 401", async () => {
    const form = formWithFile()
    mockRefreshSession.mockResolvedValue(true)
    ;(globalThis.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({}) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ id: "doc-1" }) })

    await apiUpload("/api/travel-document/doc-1/attachment", form)

    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
    expect((globalThis.fetch as jest.Mock).mock.calls[1][1].body).toBe(form)
  })

  it("surfaces the server's own reason when it refuses the file", async () => {
    ;(globalThis.fetch as jest.Mock).mockResolvedValue({
      ok: false,
      status: 400,
      json: async () => ({ message: "File exceeds the 10 MB limit." }),
    })

    const failure = (await apiUpload("/api/travel-document/doc-1/attachment", formWithFile()).catch(
      (error: unknown) => error,
    )) as ApiError

    expect(failure).toBeInstanceOf(ApiError)
    expect(failure.message).toBe("File exceeds the 10 MB limit.")
    expect(failure.status).toBe(400)
  })

  it("normalizes a network-transport failure into a friendly message", async () => {
    ;(globalThis.fetch as jest.Mock).mockRejectedValue(new TypeError("Network request failed"))

    await expect(apiUpload("/api/travel-document/doc-1/attachment", formWithFile())).rejects.toThrow(
      "Could not reach the server. Please check your connection and try again.",
    )
  })
})
