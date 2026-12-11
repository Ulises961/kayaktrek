import { fireEvent, render, waitFor } from "@testing-library/react-native"

import { formatDayDate } from "@shared/utils/date"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"

import LogDetailScreen from "../app/(app)/(drawer)/(logs)/logs/[id]/index"
import { getSession } from "../lib/auth/session"
import { loadCachedLog } from "../lib/db/logs-cache"
import { endorseLog, getLog, unendorseLog } from "../lib/logs/actions"

const mockPush = jest.fn()

jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router")
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require("react")
  return {
    ...actual,
    Stack: Object.assign(actual.Stack, { Screen: () => null }),
    useLocalSearchParams: () => ({ id: "log-1" }),
    useRouter: () => ({ push: mockPush }),
    useIsFocused: () => true,
    useFocusEffect: (effect: () => void) => useEffect(effect, [effect]),
  }
})

jest.mock("../lib/logs/actions", () => ({
  getLog: jest.fn(),
  endorseLog: jest.fn(),
  unendorseLog: jest.fn(),
}))
jest.mock("../lib/auth/session", () => ({
  getSession: jest.fn(),
}))
jest.mock("../lib/db/logs-cache", () => ({
  loadCachedLog: jest.fn(),
}))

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
const mockLoadCachedLog = loadCachedLog as jest.Mock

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

beforeEach(() => {
  jest.clearAllMocks()
  mockGetSession.mockResolvedValue(ME)
  mockLoadCachedLog.mockResolvedValue(null)
})

// M45: the log is shown on a card, like every other record's detail, and read-only. The
// owner's pencil opens the edit form on its own screen; Delete lives there.
describe("LogDetailScreen — owner", () => {
  it("shows the log on its card, with its notes, and no form", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { findByTestId, getByText, queryByText } = await render(<LogDetailScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByTestId("log-detail-card")).toBeTruthy()
    expect(getByText(formatDayDate(OWN_LOG.date))).toBeTruthy()
    expect(getByText(OWN_LOG.notes)).toBeTruthy()
    expect(getByText("3.0h")).toBeTruthy()
    expect(queryByText("Save changes")).toBeNull()
    expect(queryByText("Delete log")).toBeNull()
  })

  it("opens the edit screen from the card's pencil", async () => {
    mockGetLog.mockResolvedValue(OWN_LOG)

    const { findByLabelText } = await render(<LogDetailScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByLabelText("Edit log"))

    expect(mockPush).toHaveBeenCalledWith({
      pathname: "/logs/[id]/edit",
      params: { id: "log-1" },
    })
  })
})

describe("LogDetailScreen — someone else's log", () => {
  it("shows the card and an endorse toggle, and no pencil", async () => {
    mockGetLog.mockResolvedValue(OTHERS_LOG)

    const { findByText, queryByLabelText, getByText } = await render(<LogDetailScreen />, {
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

    const { findByText } = await render(<LogDetailScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(await findByText("Endorse this log"))

    await waitFor(() => expect(mockEndorseLog).toHaveBeenCalledWith("log-1"))
    expect(await findByText("Withdraw endorsement")).toBeTruthy()
    expect(mockUnendorseLog).not.toHaveBeenCalled()
  })
})

// The logs list caches but the detail screen did not, so offline you got a list
// of logs none of which would open. The cache carries no notes or endorsers, which
// the banner says rather than showing their absence as fact.
describe("LogDetailScreen — offline", () => {
  beforeEach(() => {
    mockGetLog.mockRejectedValue(new Error("Could not reach the server."))
  })

  it("falls back to the cached summary on its card instead of an error screen", async () => {
    mockLoadCachedLog.mockResolvedValue({
      id: "log-1",
      kind: "endorsed",
      date: "2026-06-01",
      hours: 3,
      distance: 12,
      avgSea: 2,
      endorsementCount: 1,
    })

    const { findByText, getByText, getByTestId, queryByText } = await render(<LogDetailScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText(formatDayDate("2026-06-01"))).toBeTruthy()
    expect(getByTestId("log-detail-card")).toBeTruthy()
    expect(getByText("3.0h")).toBeTruthy()
    expect(queryByText("Could not reach the server.")).toBeNull()
  })

  // M9d WP8: the paddler's own log stays editable at camp; the edit screen queues it.
  it("keeps the pencil on the paddler's own cached log, with the cache's age", async () => {
    mockLoadCachedLog.mockResolvedValue({
      id: "log-1",
      kind: "mine",
      date: "2026-06-01",
      hours: 3,
      distance: null,
      avgSea: null,
      endorsementCount: null,
    })

    const { findByLabelText, findByText } = await render(<LogDetailScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByLabelText("Edit log")).toBeTruthy()
    expect(await findByText(/Last synced 2 days ago/)).toBeTruthy()
  })

  it("offers no pencil and no endorsement toggle on a cached log from the endorsed list", async () => {
    mockLoadCachedLog.mockResolvedValue({
      id: "log-1",
      kind: "endorsed",
      date: "2026-06-01",
      hours: 3,
      distance: null,
      avgSea: null,
      endorsementCount: null,
    })

    const { findByText, queryByText, queryByLabelText } = await render(<LogDetailScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText(formatDayDate("2026-06-01"))

    expect(queryByLabelText("Edit log")).toBeNull()
    expect(queryByText("Endorse this log")).toBeNull()
    expect(queryByText("Withdraw endorsement")).toBeNull()
  })

  it("surfaces the error when the log was never cached", async () => {
    const { findByText } = await render(<LogDetailScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })
})
