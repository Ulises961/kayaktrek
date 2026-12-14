import { fireEvent, render, waitFor } from "@testing-library/react-native"
import { Alert } from "react-native"

import { formatDayDate } from "@shared/utils/date"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"

import LogScreen from "../app/(app)/(drawer)/(logs)/logs/[id]"
import { OFFLINE_ERROR_MESSAGE } from "../lib/api/client"
import { getSession } from "../lib/auth/session"
import { loadCachedLog } from "../lib/db/logs-cache"
import { enqueueMutation } from "../lib/db/mutation-queue"
import { deleteLog, endorseLog, getLog, unendorseLog, updateLog } from "../lib/logs/actions"

const mockPush = jest.fn()
const mockDismissTo = jest.fn()

jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router")
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require("react")
  return {
    ...actual,
    Stack: Object.assign(actual.Stack, { Screen: () => null }),
    useLocalSearchParams: () => ({ id: "log-1" }),
    useRouter: () => ({ push: mockPush, dismissTo: mockDismissTo }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  }
})

jest.mock("../lib/logs/actions", () => ({
  getLog: jest.fn(),
  endorseLog: jest.fn(),
  unendorseLog: jest.fn(),
  updateLog: jest.fn(),
  deleteLog: jest.fn(),
}))
jest.mock("../lib/auth/session", () => ({
  getSession: jest.fn(),
}))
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

// M9c WP7: every offline branch below now reads how old its cache is. The real
// lookup needs a database; the age itself is asserted as a relative offset so
// the expectation can't rot into an absolute date as the suite gets older.
jest.mock("../lib/db/cache-freshness", () => ({
  ...jest.requireActual("../lib/db/cache-freshness"),
  readCachedAt: jest.fn(async () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()),
}))

const mockGetLog = getLog as jest.Mock
const mockGetSession = getSession as jest.Mock
const mockEndorseLog = endorseLog as jest.Mock
const mockUnendorseLog = unendorseLog as jest.Mock
const mockUpdateLog = updateLog as jest.Mock
const mockDeleteLog = deleteLog as jest.Mock
const mockLoadCachedLog = loadCachedLog as jest.Mock
const mockEnqueue = enqueueMutation as jest.Mock

const ME = { userId: "01958f60-0000-7000-8000-00000000000a" }
const OWN_LOG = {
  id: "log-1",
  userId: ME.userId,
  date: "2026-06-01",
  hours: 3,
  distance: 12,
  avgSea: 2,
  notes: "Round the headland against the ebb",
}
const OTHERS_LOG = {
  id: "log-1",
  userId: "someone-else-id",
  date: "2026-06-01",
  hours: 3,
  distance: 12,
  avgSea: 2,
  endorsers: [],
}
const OWN_CACHED = {
  id: "log-1",
  kind: "mine",
  date: "2026-06-01",
  hours: 3,
  distance: null,
  avgSea: null,
  endorsementCount: null,
}

beforeEach(() => {
  jest.clearAllMocks()
  mockGetSession.mockResolvedValue(ME)
  mockLoadCachedLog.mockResolvedValue(null)
  // Delete confirms through Alert.alert: tap its destructive answer, as the paddler would.
  jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.style === "destructive")?.onPress?.()
  })
})

// M45: a log opens straight onto its card, read-only. The owner's pencil turns the card into
// its form in place, as the trip's cards do (M43); there is no second screen to edit on.
describe("LogScreen — owner", () => {
  it("shows the log on its card, with its notes and a pencil, and no form", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { findByText, getByText, getByLabelText, queryByTestId } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText(formatDayDate(OWN_LOG.date))).toBeTruthy()
    expect(getByText(OWN_LOG.notes)).toBeTruthy()
    expect(getByText("3.0h")).toBeTruthy()
    expect(getByLabelText("Edit log")).toBeTruthy()
    expect(queryByTestId("log-save")).toBeNull()
  })

  it("turns the card into its form in place, with Delete, Cancel and Save at its foot", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { findByLabelText, findByDisplayValue, getByTestId, queryByLabelText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(await findByLabelText("Edit log"))

    expect(await findByDisplayValue(OWN_LOG.notes)).toBeTruthy()
    expect(getByTestId("log-save")).toBeTruthy()
    expect(getByTestId("log-cancel")).toBeTruthy()
    expect(getByTestId("log-delete")).toBeTruthy()
    expect(queryByLabelText("Edit log")).toBeNull()
    expect(mockPush).not.toHaveBeenCalled()
  })

  // With the keyboard open, a tap on Save must reach Save: by default the first tap on a
  // scroll view only dismisses the keyboard, and the save is never sent.
  it("lets Save take the first tap while the keyboard is open", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { root, findByLabelText } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })
    await findByLabelText("Edit log")

    expect(root?.queryAll((node) => node.props.keyboardShouldPersistTaps === "handled").length).toBeGreaterThan(0)
  })

  it("saves the change and shows the log as the server now holds it", async () => {
    mockGetLog.mockResolvedValueOnce(OWN_LOG).mockResolvedValue({ ...OWN_LOG, hours: 4 })
    mockUpdateLog.mockResolvedValue({ ...OWN_LOG, hours: 4 })

    const { findByLabelText, findByDisplayValue, getByTestId, findByText, queryByTestId } = await render(
      <LogScreen />,
      { wrapper: WithCachedSurfaces },
    )
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.changeText(await findByDisplayValue("3"), "4")
    await fireEvent.press(getByTestId("log-save"))

    expect(await findByText("4.0h")).toBeTruthy()
    expect(mockUpdateLog).toHaveBeenCalledWith("log-1", expect.objectContaining({ hours: 4, notes: OWN_LOG.notes }))
    expect(queryByTestId("log-save")).toBeNull()
  })

  it("keeps the form and says why when the server refuses the change", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)
    mockUpdateLog.mockRejectedValue(new Error("Hours must be positive."))

    const { findByLabelText, getByTestId, findByText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.press(getByTestId("log-save"))

    expect(await findByText("Hours must be positive.")).toBeTruthy()
    expect(getByTestId("log-save")).toBeTruthy()
  })

  it("leaves the log as it was on Cancel", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { findByLabelText, findByDisplayValue, getByTestId, findByText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.changeText(await findByDisplayValue("3"), "9")
    await fireEvent.press(getByTestId("log-cancel"))

    expect(await findByText("3.0h")).toBeTruthy()
    expect(mockUpdateLog).not.toHaveBeenCalled()
  })

  it("asks before deleting, then returns to the list rather than the deleted log", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)
    mockDeleteLog.mockResolvedValue(undefined)

    const { findByLabelText, getByTestId } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.press(getByTestId("log-delete"))

    expect(Alert.alert).toHaveBeenCalledWith("Delete this log?", "This can't be undone.", expect.any(Array))
    await waitFor(() => expect(mockDeleteLog).toHaveBeenCalledWith("log-1"))
    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith("/logs"))
  })

  it("keeps the log when the delete is not confirmed", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined)
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { findByLabelText, getByTestId } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.press(getByTestId("log-delete"))

    expect(mockDeleteLog).not.toHaveBeenCalled()
    expect(mockDismissTo).not.toHaveBeenCalled()
    expect(getByTestId("log-save")).toBeTruthy()
  })
})

describe("LogScreen — someone else's log", () => {
  it("shows the card and an endorse toggle, and no pencil", async () => {
    mockGetLog.mockResolvedValue(OTHERS_LOG)

    const { findByText, queryByLabelText, getByText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("3.0h")).toBeTruthy()
    expect(queryByLabelText("Edit log")).toBeNull()
    expect(getByText("Endorse this log")).toBeTruthy()
  })

  it("endorses, then shows the withdraw option once the server agrees", async () => {
    mockGetLog
      .mockResolvedValueOnce(OTHERS_LOG)
      .mockResolvedValueOnce({ ...OTHERS_LOG, endorsers: [{ id: ME.userId }] })
    mockEndorseLog.mockResolvedValue(undefined)

    const { findByText } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByText("Endorse this log"))

    await waitFor(() => expect(mockEndorseLog).toHaveBeenCalledWith("log-1"))
    expect(await findByText("Withdraw endorsement")).toBeTruthy()
    expect(mockUnendorseLog).not.toHaveBeenCalled()
  })

  it("says why the endorsement failed", async () => {
    mockGetLog.mockResolvedValue(OTHERS_LOG)
    mockEndorseLog.mockRejectedValue(new Error("Only a crewmate can endorse this log."))

    const { findByText } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByText("Endorse this log"))

    expect(await findByText("Only a crewmate can endorse this log.")).toBeTruthy()
  })
})

// The logs list caches but the log screen did not, so offline you got a list of logs none
// of which would open. The cache carries no notes or endorsers, which the banner says rather
// than showing their absence as fact.
describe("LogScreen — offline", () => {
  beforeEach(() => {
    mockGetLog.mockRejectedValue(new Error("Could not reach the server."))
    mockUpdateLog.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
    mockDeleteLog.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
  })

  it("falls back to the cached summary on its card instead of an error screen", async () => {
    mockLoadCachedLog.mockResolvedValue({ ...OWN_CACHED, kind: "endorsed", distance: 12, avgSea: 2 })

    const { findByText, getByText, queryByText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText(formatDayDate("2026-06-01"))).toBeTruthy()
    expect(getByText("3.0h")).toBeTruthy()
    expect(queryByText("Could not reach the server.")).toBeNull()
  })

  it("fetches the log again on Retry sync", async () => {
    mockLoadCachedLog.mockResolvedValue(OWN_CACHED)
    const { findByLabelText, findByText, queryByText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText(/Last synced 2 days ago/)
    mockGetLog.mockResolvedValue(OWN_LOG)

    await fireEvent.press(await findByLabelText("Retry sync"))

    expect(await findByText(OWN_LOG.notes)).toBeTruthy()
    expect(queryByText(/Last synced/)).toBeNull()
  })

  // M9d WP8: the paddler's own log stays editable at camp; the change is queued.
  it("keeps the pencil on the paddler's own cached log, with the cache's age", async () => {
    mockLoadCachedLog.mockResolvedValue(OWN_CACHED)

    const { findByLabelText, findByText } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByLabelText("Edit log")).toBeTruthy()
    expect(await findByText(/Last synced 2 days ago/)).toBeTruthy()
  })

  // The cached card holds no notes; an empty notes box must not blank the notes the server
  // already has.
  it("queues an edit without touching the notes it never had, and closes the form", async () => {
    mockLoadCachedLog.mockResolvedValue(OWN_CACHED)

    const { findByLabelText, getByTestId, queryByTestId } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.press(getByTestId("log-save"))

    await waitFor(() => expect(mockEnqueue).toHaveBeenCalled())
    const envelope = mockEnqueue.mock.calls[0][0]
    expect(envelope).toMatchObject({ entityType: "log", operation: "update", entityId: "log-1" })
    expect(envelope.payload).not.toHaveProperty("notes")
    await waitFor(() => expect(queryByTestId("log-save")).toBeNull())
  })

  it("queues a delete once confirmed, and returns to the list", async () => {
    mockLoadCachedLog.mockResolvedValue(OWN_CACHED)

    const { findByLabelText, getByTestId } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByLabelText("Edit log"))
    await fireEvent.press(getByTestId("log-delete"))

    await waitFor(() => expect(mockDismissTo).toHaveBeenCalledWith("/logs"))
    expect(mockEnqueue).toHaveBeenCalledWith(
      expect.objectContaining({ entityType: "log", operation: "delete", entityId: "log-1" }),
    )
  })

  it("offers no pencil and no endorsement toggle on a cached log from the endorsed list", async () => {
    mockLoadCachedLog.mockResolvedValue({ ...OWN_CACHED, kind: "endorsed" })

    const { findByText, queryByText, queryByLabelText } = await render(<LogScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText(formatDayDate("2026-06-01"))

    expect(queryByLabelText("Edit log")).toBeNull()
    expect(queryByText("Endorse this log")).toBeNull()
    expect(queryByText("Withdraw endorsement")).toBeNull()
  })

  it("surfaces the error when the log was never cached", async () => {
    const { findByText } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })
})

describe("LogScreen — a log with only its date", () => {
  it("opens the form with the unrecorded fields empty", async () => {
    mockGetLog.mockResolvedValue({ id: "log-1", userId: ME.userId, date: "2026-06-01" })
    const { findByLabelText, queryByDisplayValue } = await render(<LogScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.press(await findByLabelText("Edit log"))

    expect(queryByDisplayValue("null")).toBeNull()
    expect(queryByDisplayValue("undefined")).toBeNull()
  })
})
