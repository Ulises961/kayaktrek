import { fireEvent, render, waitFor } from "@testing-library/react-native"
import { Alert } from "react-native"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"

import LogEditScreen from "../app/(app)/(drawer)/(logs)/logs/[id]/edit"
import { OFFLINE_ERROR_MESSAGE } from "../lib/api/client"
import { getSession } from "../lib/auth/session"
import { loadCachedLog } from "../lib/db/logs-cache"
import { enqueueMutation } from "../lib/db/mutation-queue"
import { deleteLog, getLog, updateLog } from "../lib/logs/actions"

const mockBack = jest.fn()
const mockDismissTo = jest.fn()

jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router")
  return {
    ...actual,
    Stack: Object.assign(actual.Stack, { Screen: () => null }),
    useLocalSearchParams: () => ({ id: "log-1" }),
    useRouter: () => ({ back: mockBack, dismissTo: mockDismissTo }),
    useIsFocused: () => true,
  }
})
jest.mock("../lib/logs/actions", () => ({
  getLog: jest.fn(),
  updateLog: jest.fn(),
  deleteLog: jest.fn(),
}))
jest.mock("../lib/auth/session", () => ({ getSession: jest.fn() }))
jest.mock("../lib/db/logs-cache", () => ({
  loadCachedLog: jest.fn(),
  upsertCachedLog: jest.fn(async () => undefined),
  removeCachedLog: jest.fn(async () => undefined),
}))
jest.mock("../lib/db/mutation-queue", () => ({
  ...jest.requireActual("../lib/db/mutation-queue"),
  enqueueMutation: jest.fn(async () => "mutation-1"),
}))
jest.mock("../lib/db/push-pending", () => ({ requestPush: jest.fn() }))
jest.mock("../lib/db/cache-freshness", () => ({
  ...jest.requireActual("../lib/db/cache-freshness"),
  readCachedAt: jest.fn(async () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()),
}))

const mockGetLog = getLog as jest.Mock
const mockUpdateLog = updateLog as jest.Mock
const mockDeleteLog = deleteLog as jest.Mock
const mockLoadCachedLog = loadCachedLog as jest.Mock
const mockEnqueue = enqueueMutation as jest.Mock

const ME = { userId: "01958f60-0000-7000-8000-00000000000a" }
const OWN_LOG = { id: "log-1", userId: ME.userId, date: "2026-06-01", hours: 3, distance: 12, avgSea: 2 }

function confirmEveryAlert() {
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.text !== "Cancel")?.onPress?.()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  ;(getSession as jest.Mock).mockResolvedValue(ME)
  mockLoadCachedLog.mockResolvedValue(null)
  confirmEveryAlert()
})

// The owner's edit form, on its own screen with Save pinned at the foot (M45). Delete
// lives at the end of the fields, as on every other record's edit.
describe("LogEditScreen — online", () => {
  it("starts from the log and saves it, then goes back to its card", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)
    mockUpdateLog.mockResolvedValue({ ...OWN_LOG, hours: 4 })

    const { findByDisplayValue, getByTestId } = await render(<LogEditScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.changeText(await findByDisplayValue("3"), "4")
    await fireEvent.press(getByTestId("log-form-submit"))

    await waitFor(() =>
      expect(mockUpdateLog).toHaveBeenCalledWith("log-1", expect.objectContaining({ hours: 4 })),
    )
    expect(mockBack).toHaveBeenCalledTimes(1)
  })

  it("shows the server's refusal and stays on the form", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)
    mockUpdateLog.mockRejectedValue(new Error("Hours must be positive."))

    const { findByTestId, findByText } = await render(<LogEditScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(await findByTestId("log-form-submit"))

    expect(await findByText("Hours must be positive.")).toBeTruthy()
    expect(mockBack).not.toHaveBeenCalled()
  })

  it("asks before deleting, then returns to the list rather than the deleted log", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)
    mockDeleteLog.mockResolvedValue(undefined)

    const { findByText } = await render(<LogEditScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByText("Delete log"))

    expect(Alert.alert).toHaveBeenCalledWith(
      "Delete this log?",
      "This can't be undone.",
      expect.any(Array),
    )
    await waitFor(() => expect(mockDeleteLog).toHaveBeenCalledWith("log-1"))
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith("/logs"))
  })

  it("offers no form for someone else's log", async () => {
    mockGetLog.mockResolvedValue({ ...OWN_LOG, userId: "someone-else-id" })

    const { findByText, queryByTestId } = await render(<LogEditScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("Only the paddler who logged this can edit it.")).toBeTruthy()
    expect(queryByTestId("log-form-submit")).toBeNull()
  })
})

// M9d WP8: the paddler's own log stays editable at camp; changes are queued.
describe("LogEditScreen — offline, own cached log", () => {
  beforeEach(() => {
    mockGetLog.mockRejectedValue(new Error("Could not reach the server."))
    mockLoadCachedLog.mockResolvedValue({
      id: "log-1",
      kind: "mine",
      date: "2026-06-01",
      hours: 3,
      distance: null,
      avgSea: null,
      endorsementCount: null,
    })
    mockUpdateLog.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
    mockDeleteLog.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
  })

  it("offers the form from the cache, saying how old the cache is", async () => {
    const { findByText, findByTestId } = await render(<LogEditScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByTestId("log-form-submit")).toBeTruthy()
    expect(await findByText(/Last synced 2 days ago/)).toBeTruthy()
  })

  // The cached card holds no notes; an empty notes box must not blank the notes the
  // server already has.
  it("queues an edit without touching the notes it never had, and goes back", async () => {
    const { findByTestId } = await render(<LogEditScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.press(await findByTestId("log-form-submit"))

    await waitFor(() => expect(mockEnqueue).toHaveBeenCalled())
    const envelope = mockEnqueue.mock.calls[0][0]
    expect(envelope).toMatchObject({ entityType: "log", operation: "update", entityId: "log-1" })
    expect(envelope.payload).not.toHaveProperty("notes")
    await waitFor(() => expect(mockBack).toHaveBeenCalledTimes(1))
  })

  it("queues a delete once confirmed, and returns to the list", async () => {
    const { findByText } = await render(<LogEditScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.press(await findByText("Delete log"))

    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith("/logs"))
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "log", operation: "delete", entityId: "log-1" }),
    )
  })
})
