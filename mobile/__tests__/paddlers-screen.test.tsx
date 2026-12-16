import { fireEvent, render, waitFor } from "@testing-library/react-native"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"
import { OFFLINE_ERROR_MESSAGE } from "../lib/api/client"
import { readCachedAt } from "../lib/db/cache-freshness"
import { Alert } from "react-native"

import PaddlersScreen from "../app/(app)/(drawer)/(paddlers)/paddlers/index"
import { blockPaddler, listBlocks, unblockPaddler } from "../lib/blocks/actions"
import { getSession } from "../lib/auth/session"
import {
  acceptConnection,
  listConnections,
  removeConnection,
  requestConnection,
  searchPaddlers,
} from "../lib/connections/actions"
import { loadBlocksCache, loadConnectionsCache } from "../lib/db/paddlers-cache"

jest.mock("../lib/connections/actions", () => ({
  searchPaddlers: jest.fn(),
  listConnections: jest.fn(),
  requestConnection: jest.fn(),
  acceptConnection: jest.fn(),
  removeConnection: jest.fn(),
}))
jest.mock("../lib/blocks/actions", () => ({
  listBlocks: jest.fn(),
  blockPaddler: jest.fn(),
  unblockPaddler: jest.fn(),
}))
jest.mock("../lib/auth/session", () => ({
  getSession: jest.fn(),
}))
jest.mock("../lib/db/paddlers-cache", () => ({
  loadConnectionsCache: jest.fn(),
  saveConnectionsCache: jest.fn(),
  loadBlocksCache: jest.fn(),
  saveBlocksCache: jest.fn(),
}))

// M9c WP7: every offline branch below now reads how old its cache is. The real
// lookup needs a database; the age itself is asserted as a relative offset so
// the expectation can't rot into an absolute date as the suite gets older.
jest.mock("../lib/db/cache-freshness", () => ({
  ...jest.requireActual("../lib/db/cache-freshness"),
  readCachedAt: jest.fn(async () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()),
}))

const mockSearchPaddlers = searchPaddlers as jest.Mock
const mockListConnections = listConnections as jest.Mock
const mockRequestConnection = requestConnection as jest.Mock
const mockAcceptConnection = acceptConnection as jest.Mock
const mockRemoveConnection = removeConnection as jest.Mock
const mockListBlocks = listBlocks as jest.Mock
const mockBlockPaddler = blockPaddler as jest.Mock
const mockUnblockPaddler = unblockPaddler as jest.Mock
const mockGetSession = getSession as jest.Mock
const mockLoadConnectionsCache = loadConnectionsCache as jest.Mock
const mockLoadBlocksCache = loadBlocksCache as jest.Mock
const mockReadCachedAt = readCachedAt as jest.Mock

const ME = { userId: "01958f60-0000-7000-8000-00000000000a", email: "me@example.com" }

const INCOMING = {
  id: "conn-incoming",
  status: "pending",
  requester: { id: "ada-id", username: "ada", name: "Ada" },
  addressee: { id: ME.userId, username: "me", name: "Me" },
}
const OUTGOING = {
  id: "conn-outgoing",
  status: "pending",
  requester: { id: ME.userId, username: "me", name: "Me" },
  addressee: { id: "bo-id", username: "bo", name: "Bo" },
}
const ACCEPTED = {
  id: "conn-accepted",
  status: "accepted",
  requester: { id: ME.userId, username: "me", name: "Me" },
  addressee: { id: "cy-id", username: "cy", name: "Cy" },
}

// Block/Unblock confirm via Alert.alert (M9k) — simulate the user tapping the
// non-Cancel button, same as real usage.
jest.spyOn(Alert, "alert").mockImplementation((_title, _message, buttons) => {
  const confirmButton = buttons?.find((button) => button.text !== "Cancel")
  confirmButton?.onPress?.()
})

beforeEach(() => {
  mockSearchPaddlers.mockReset()
  mockListConnections.mockReset()
  mockRequestConnection.mockReset()
  mockAcceptConnection.mockReset()
  mockRemoveConnection.mockReset()
  mockListBlocks.mockReset()
  mockBlockPaddler.mockReset()
  mockUnblockPaddler.mockReset()
  mockGetSession.mockReset()
  mockGetSession.mockResolvedValue(ME)
  mockListConnections.mockResolvedValue([])
  mockListBlocks.mockResolvedValue([])
  mockLoadConnectionsCache.mockReset().mockResolvedValue([])
  mockLoadBlocksCache.mockReset().mockResolvedValue([])
  mockReadCachedAt.mockResolvedValue(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString())
})

// M45: two tabs. Buddies opens first, with the search bar on top of the list; the
// blocklist is its own tab.
describe("PaddlersScreen — layout", () => {
  it("opens on the buddies, with the search bar above them and no Search tab", async () => {
    mockListConnections.mockResolvedValue([ACCEPTED])

    const { findByText, getByPlaceholderText, queryByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("@cy")).toBeTruthy()
    expect(getByPlaceholderText("Search paddlers")).toBeTruthy()
    expect(queryByText("Search")).toBeNull()
  })

  it("says so with a panel when a search finds nobody", async () => {
    mockSearchPaddlers.mockResolvedValue({ items: [], total: 0, page: 1, pages: 0 })

    const { getByPlaceholderText, findByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "nobody")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")

    expect(await findByText("No paddlers found")).toBeTruthy()
  })

  it("shows the buddies again once the search is cleared", async () => {
    mockListConnections.mockResolvedValue([ACCEPTED])
    mockSearchPaddlers.mockResolvedValue({
      items: [{ id: "ada-id", username: "ada", name: "Ada", relationship: "none" }],
      total: 1,
      page: 1,
      pages: 1,
    })

    const { getByPlaceholderText, findByText, queryByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText("@cy")
    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "ada")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")
    expect(await findByText("@ada")).toBeTruthy()
    expect(queryByText("@cy")).toBeNull()

    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "")

    expect(await findByText("@cy")).toBeTruthy()
    expect(queryByText("@ada")).toBeNull()
  })

  it("says the blocklist is empty with a panel, not a bare line", async () => {
    const { getByText, findByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(getByText("Blocked"))

    expect(await findByText("No blocked paddlers")).toBeTruthy()
  })
})

describe("PaddlersScreen — search", () => {
  it("searches and shows a Connect button for a paddler with no relationship", async () => {
    mockSearchPaddlers.mockResolvedValue({
      items: [{ id: "ada-id", username: "ada", name: "Ada", relationship: "none" }],
      total: 1,
      page: 1,
      pages: 1,
    })

    const { getByPlaceholderText, findByText, getByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "ada")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")

    expect(await findByText("@ada")).toBeTruthy()
    expect(getByText("Connect")).toBeTruthy()
  })

  it("sends a connection request and shows Requested instead of Connect", async () => {
    mockSearchPaddlers.mockResolvedValue({
      items: [{ id: "ada-id", username: "ada", name: "Ada", relationship: "none" }],
      total: 1,
      page: 1,
      pages: 1,
    })
    mockRequestConnection.mockResolvedValue({
      id: "new-conn",
      status: "pending",
      requester: ME,
      addressee: { id: "ada-id", username: "ada", name: "Ada" },
    })

    const { getByPlaceholderText, findByText, getByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "ada")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")
    await findByText("@ada")

    await fireEvent.press(getByText("Connect"))

    expect(mockRequestConnection).toHaveBeenCalledWith({ username: "ada", userId: "ada-id" })
    expect(await findByText("Requested")).toBeTruthy()
  })

  it("cancels a pending outgoing request and reverts the button to Connect", async () => {
    mockSearchPaddlers.mockResolvedValue({
      items: [
        {
          id: "ada-id",
          username: "ada",
          name: "Ada",
          relationship: "pending_outgoing",
          connectionId: "conn-outgoing",
        },
      ],
      total: 1,
      page: 1,
      pages: 1,
    })
    mockRemoveConnection.mockResolvedValue(undefined)

    const { getByPlaceholderText, findByText, getByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "ada")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")
    await findByText("Requested")

    await fireEvent.press(getByText("Requested"))

    expect(mockRemoveConnection).toHaveBeenCalledWith("conn-outgoing")
    expect(await findByText("Connect")).toBeTruthy()
  })

  it("surfaces a thrown search error", async () => {
    mockSearchPaddlers.mockRejectedValue(new Error("Could not reach the server."))

    const { getByPlaceholderText, findByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "ada")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })

  it("shows an offline-specific message for a transport-level search failure, not a generic error", async () => {
    mockSearchPaddlers.mockRejectedValue(
      new Error("Could not reach the server. Please check your connection and try again."),
    )

    const { getByPlaceholderText, findByText, queryByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.changeText(getByPlaceholderText("Search paddlers"), "ada")
    await fireEvent(getByPlaceholderText("Search paddlers"), "submitEditing")

    expect(await findByText(/search needs a connection/i)).toBeTruthy()
    expect(queryByText("Could not reach the server. Please check your connection and try again.")).toBeNull()
  })
})

describe("PaddlersScreen — buddies tab", () => {
  it("shows an incoming request with Accept, and accepting removes it from the list", async () => {
    mockListConnections.mockResolvedValueOnce([INCOMING])
    mockAcceptConnection.mockResolvedValue({ ...INCOMING, status: "accepted" })

    const { findByText, getByText, queryByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("@ada")).toBeTruthy()

    mockListConnections.mockResolvedValueOnce([])
    await fireEvent.press(getByText("Accept"))

    await waitFor(() => {
      expect(mockAcceptConnection).toHaveBeenCalledWith("conn-incoming")
    })
    await waitFor(() => {
      expect(queryByText("@ada")).toBeNull()
    })
  })

  it("shows an accepted buddy with Remove and Block", async () => {
    mockListConnections.mockResolvedValueOnce([ACCEPTED])

    const { findByText, getByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("@cy")).toBeTruthy()
    expect(getByText("Remove")).toBeTruthy()
    expect(getByText("Block")).toBeTruthy()
  })

  it("blocking a buddy asks for confirmation before calling blockPaddler", async () => {
    mockListConnections.mockResolvedValueOnce([ACCEPTED])
    mockBlockPaddler.mockResolvedValue({ id: "block-1", blocked: { username: "cy", name: "Cy" } })

    const { findByText, getByText, queryByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })
    await findByText("@cy")

    await fireEvent.press(getByText("Block"))

    expect(Alert.alert).toHaveBeenCalledWith(
      "Block Cy?",
      expect.any(String),
      expect.any(Array),
    )
    await waitFor(() => {
      expect(mockBlockPaddler).toHaveBeenCalledWith({ username: "cy", userId: "cy-id" })
    })
    await waitFor(() => {
      expect(queryByText("@cy")).toBeNull()
    })
  })

  it("shows Cancel for an outgoing request, not Accept", async () => {
    mockListConnections.mockResolvedValueOnce([OUTGOING])

    const { findByText, getByText, queryByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("@bo")).toBeTruthy()
    expect(getByText("Cancel")).toBeTruthy()
    expect(queryByText("Accept")).toBeNull()
  })

  it("falls back to the cached buddy list when offline, disabling actions", async () => {
    mockListConnections.mockRejectedValueOnce(new Error("Could not reach the server."))
    mockLoadConnectionsCache.mockResolvedValueOnce([ACCEPTED])

    const { findByText, getByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("@cy")).toBeTruthy()
    expect(getByText(/Can't reach the server\./)).toBeTruthy()
    expect(getByText(/Last synced 2 days ago/)).toBeTruthy()

    await fireEvent.press(getByText("Remove"))
    expect(mockRemoveConnection).not.toHaveBeenCalled()
  })

  // A synced empty list is an answer: no buddies yet. It used to be read as
  // "nothing cached" and shown as an error, offline, indefinitely.
  it("shows a synced empty buddy list offline as empty, not as an error", async () => {
    mockListConnections.mockRejectedValueOnce(new Error(OFFLINE_ERROR_MESSAGE))
    mockLoadConnectionsCache.mockResolvedValueOnce([])

    const { findByText, queryByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText(/Last synced 2 days ago/)).toBeTruthy()
    expect(queryByText(OFFLINE_ERROR_MESSAGE)).toBeNull()
    expect(queryByText("Buddies need a connection.")).toBeNull()
  })

  it("leaves the network error to the banner when nothing was ever synced", async () => {
    mockReadCachedAt.mockResolvedValue(null)
    mockListConnections.mockRejectedValueOnce(new Error(OFFLINE_ERROR_MESSAGE))
    mockLoadConnectionsCache.mockResolvedValueOnce([])

    const { findByText, queryByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("Buddies need a connection.")).toBeTruthy()
    expect(queryByText(OFFLINE_ERROR_MESSAGE)).toBeNull()
  })
})

describe("PaddlersScreen — blocked tab", () => {
  it("shows a blocked paddler and unblocks on press", async () => {
    mockListBlocks.mockResolvedValueOnce([
      { id: "block-1", blocked: { username: "troll", name: "Troll" } },
    ])
    mockUnblockPaddler.mockResolvedValue(undefined)

    const { findByText, getByText, queryByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("Blocked"))

    expect(await findByText("@troll")).toBeTruthy()

    mockListBlocks.mockResolvedValueOnce([])
    await fireEvent.press(getByText("Unblock"))

    expect(Alert.alert).toHaveBeenCalledWith(
      "Unblock Troll?",
      expect.any(String),
      expect.any(Array),
    )
    await waitFor(() => {
      expect(mockUnblockPaddler).toHaveBeenCalledWith("block-1")
    })
    await waitFor(() => {
      expect(queryByText("@troll")).toBeNull()
    })
  })

  it("falls back to the cached blocklist when offline, disabling unblock", async () => {
    mockListBlocks.mockRejectedValueOnce(new Error("Could not reach the server."))
    mockLoadBlocksCache.mockResolvedValueOnce([
      { id: "block-1", blocked: { username: "troll", name: "Troll" } },
    ])

    const { findByText, getByText } = await render(<PaddlersScreen />, { wrapper: WithCachedSurfaces })
    await fireEvent.press(getByText("Blocked"))

    expect(await findByText("@troll")).toBeTruthy()
    expect(getByText(/Can't reach the server\./)).toBeTruthy()
    expect(getByText(/Last synced 2 days ago/)).toBeTruthy()

    await fireEvent.press(getByText("Unblock"))
    expect(mockUnblockPaddler).not.toHaveBeenCalled()
  })
})

// The lists are null until the server answers; the screen used to be blank for that long.
describe("PaddlersScreen — while loading", () => {
  const pending = () => new Promise<never>(() => {})

  it("shows a spinner, not the empty panel, until the buddies arrive", async () => {
    mockListConnections.mockReturnValue(pending())

    const { findByTestId, queryByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByTestId("buddies-loading")).toBeTruthy()
    expect(queryByText("No buddies yet")).toBeNull()
  })

  it("replaces the spinner with the empty panel once the server answers", async () => {
    const { findByText, queryByTestId } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("No buddies yet")).toBeTruthy()
    expect(queryByTestId("buddies-loading")).toBeNull()
  })

  it("shows the error without a spinner when the fetch fails", async () => {
    // Never synced: a synced copy, even an empty one, is shown instead of the error.
    mockReadCachedAt.mockResolvedValue(null)
    mockListConnections.mockRejectedValue(new Error("Server exploded."))

    const { findByText, queryByTestId } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("Server exploded.")).toBeTruthy()
    expect(queryByTestId("buddies-loading")).toBeNull()
  })

  it("shows a spinner until the blocklist arrives", async () => {
    mockListBlocks.mockReturnValue(pending())

    const { findByTestId, getByText, queryByText } = await render(<PaddlersScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(getByText("Blocked"))

    expect(await findByTestId("blocked-loading")).toBeTruthy()
    expect(queryByText("No blocked paddlers")).toBeNull()
  })
})
