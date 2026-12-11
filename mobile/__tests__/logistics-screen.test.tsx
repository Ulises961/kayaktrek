import { fireEvent, render, waitFor } from "@testing-library/react-native"
import { Alert, Linking } from "react-native"

import { formatDayDate } from "@shared/utils/date"

import { WithCachedSurfaces } from "../test-utils/cached-surfaces"
import { OFFLINE_ERROR_MESSAGE } from "../lib/api/client"

import LogisticsScreen from "../app/(app)/(drawer)/(trips)/trips/[id]/(tabs)/logistics"
import { getSession } from "../lib/auth/session"
import {
  addShuttlePassenger,
  createShuttleVehicle,
  removeShuttlePassenger,
  createTravelDocument,
  deleteShuttleVehicle,
  deleteTravelDocument,
  deleteTravelDocumentAttachment,
  getShuttleVehicles,
  getTravelDocuments,
  updateShuttleVehicle,
  updateTravelDocument,
  uploadTravelDocumentAttachment,
} from "../lib/logistics/actions"
import { pickAttachment } from "../lib/logistics/pick-attachment"
import { openAttachment } from "../lib/logistics/open-attachment"
import { getTrip } from "../lib/trips/actions"
import { loadLogisticsCache } from "../lib/db/logistics-cache"
import { readCachedAt } from "../lib/db/cache-freshness"

jest.mock("expo-router", () => {
  const actual = jest.requireActual("expo-router")
  return {
    ...actual,
    Stack: Object.assign(actual.Stack, { Screen: () => null }),
    useLocalSearchParams: () => ({ id: "trip-1" }),
    useIsFocused: () => true,
  }
})
jest.mock("../lib/trips/actions", () => ({
  getTrip: jest.fn(),
}))
jest.mock("../lib/auth/session", () => ({
  getSession: jest.fn(),
}))
jest.mock("../lib/db/logistics-cache", () => ({ loadLogisticsCache: jest.fn() }))
jest.mock("../lib/db/offline-float-plan", () => ({ loadOfflineCrew: jest.fn(async () => []) }))
jest.mock("../lib/db/cache-freshness", () => ({
  ...jest.requireActual("../lib/db/cache-freshness"),
  readCachedAt: jest.fn(async () => new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString()),
}))
jest.mock("../lib/logistics/open-attachment", () => ({
  ...jest.requireActual("../lib/logistics/open-attachment"),
  openAttachment: jest.fn(),
}))
jest.mock("../lib/logistics/pick-attachment", () => ({ pickAttachment: jest.fn() }))
jest.mock("../lib/logistics/actions", () => ({
  uploadTravelDocumentAttachment: jest.fn(),
  deleteTravelDocumentAttachment: jest.fn(),
  getTravelDocuments: jest.fn(),
  getShuttleVehicles: jest.fn(),
  createTravelDocument: jest.fn(),
  updateTravelDocument: jest.fn(),
  deleteTravelDocument: jest.fn(),
  createShuttleVehicle: jest.fn(),
  updateShuttleVehicle: jest.fn(),
  deleteShuttleVehicle: jest.fn(),
  addShuttlePassenger: jest.fn(),
  removeShuttlePassenger: jest.fn(),
}))

const mockGetTrip = getTrip as jest.Mock
const mockGetSession = getSession as jest.Mock
const mockGetTravelDocuments = getTravelDocuments as jest.Mock
const mockGetShuttleVehicles = getShuttleVehicles as jest.Mock
const mockCreateTravelDocument = createTravelDocument as jest.Mock
const mockDeleteTravelDocument = deleteTravelDocument as jest.Mock
const mockUpdateTravelDocument = updateTravelDocument as jest.Mock
const mockUpdateShuttleVehicle = updateShuttleVehicle as jest.Mock
const mockDeleteShuttleVehicle = deleteShuttleVehicle as jest.Mock
const mockCreateShuttleVehicle = createShuttleVehicle as jest.Mock
const mockLoadLogisticsCache = loadLogisticsCache as jest.Mock
const mockReadCachedAt = readCachedAt as jest.Mock
const mockOpenAttachment = openAttachment as jest.Mock
const mockPickAttachment = pickAttachment as jest.Mock
const mockUploadAttachment = uploadTravelDocumentAttachment as jest.Mock
const mockDeleteAttachment = deleteTravelDocumentAttachment as jest.Mock
const mockAddPassenger = addShuttlePassenger as jest.Mock
const mockRemovePassenger = removeShuttlePassenger as jest.Mock

const LEADER = { id: "m-leader", role: "leader", user: { id: "leader-1", name: "Lea", surname: "Der" } }

beforeEach(() => {
  mockGetTrip.mockReset()
  mockGetSession.mockReset()
  mockGetTravelDocuments.mockReset()
  mockGetShuttleVehicles.mockReset()
  mockCreateTravelDocument.mockReset()
  mockDeleteTravelDocument.mockReset()
  mockUpdateTravelDocument.mockReset()
  mockUpdateShuttleVehicle.mockReset()
  mockDeleteShuttleVehicle.mockReset()
  mockCreateShuttleVehicle.mockReset()
  mockOpenAttachment.mockReset().mockResolvedValue(undefined)
  mockPickAttachment.mockReset()
  mockUploadAttachment.mockReset()
  mockDeleteAttachment.mockReset().mockResolvedValue(undefined)
  mockAddPassenger.mockReset()
  mockRemovePassenger.mockReset()
  // Removing a file confirms through Alert.alert (the destructive-action convention): tap the
  // destructive button, the way the paddler would.
  jest.spyOn(Alert, "alert").mockReset().mockImplementation((_title, _message, buttons) => {
    buttons?.find((button) => button.style === "destructive")?.onPress?.()
  })
  jest.spyOn(Linking, "openURL").mockReset().mockResolvedValue(true)
  mockGetTrip.mockResolvedValue({ id: "trip-1", travellers: [LEADER] })
  mockGetSession.mockResolvedValue({ userId: "leader-1" })
  // Never cached, unless a test says otherwise: an empty cache with no
  // recorded sync is "nothing to show", so the error paths stay reachable.
  mockLoadLogisticsCache.mockReset().mockResolvedValue({ documents: [], vehicles: [] })
  mockReadCachedAt.mockResolvedValue(null)
})

describe("LogisticsScreen", () => {
  it("shows empty panels for both sections when there is nothing yet", async () => {
    mockGetTravelDocuments.mockResolvedValue([])
    mockGetShuttleVehicles.mockResolvedValue([])

    const { findByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("No travel documents yet")).toBeTruthy()
    expect(await findByText("No vehicles yet")).toBeTruthy()
  })

  it("lists travel documents and shuttle vehicles once loaded", async () => {
    mockGetTravelDocuments.mockResolvedValue([
      { id: "doc-1", type: "permit", name: "National park permit", ownerId: "leader-1" },
    ])
    mockGetShuttleVehicles.mockResolvedValue([
      {
        id: "veh-1",
        arrangedById: "m-leader",
        driverName: "Lea",
        seatsAvailable: 4,
        kayakSpots: 2,
        passengers: [],
      },
    ])

    const { findByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("National park permit")).toBeTruthy()
    expect(await findByText("Driver: Lea")).toBeTruthy()
  })

  it("adds a travel document and reflects it in the list without a second full load", async () => {
    mockGetTravelDocuments.mockResolvedValue([])
    mockGetShuttleVehicles.mockResolvedValue([])
    mockCreateTravelDocument.mockResolvedValue({
      id: "doc-new",
      type: "accommodation",
      name: "Hostel booking",
      ownerId: "leader-1",
    })

    const { findByText, getByText, getByLabelText, findByPlaceholderText } = await render(
      <LogisticsScreen />,
      { wrapper: WithCachedSurfaces },
    )
    await findByText("No travel documents yet")

    await fireEvent.press(getByLabelText("Add travel document"))
    const nameInput = await findByPlaceholderText("Name (e.g. Ferry booking)")
    await fireEvent.changeText(nameInput, "Hostel booking")
    await waitFor(() => expect(nameInput.props.value).toBe("Hostel booking"))
    await fireEvent.press(getByText("Add document"))

    await waitFor(() => {
      expect(mockCreateTravelDocument).toHaveBeenCalledWith(
        "trip-1",
        expect.objectContaining({ type: "accommodation", name: "Hostel booking" }),
      )
    })
    expect(await findByText("Hostel booking")).toBeTruthy()
  })

  it("surfaces a thrown error from the initial load", async () => {
    mockGetTravelDocuments.mockRejectedValue(new Error("Could not reach the server."))
    mockGetShuttleVehicles.mockResolvedValue([])

    const { findByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Could not reach the server.")).toBeTruthy()
  })
})

describe("LogisticsScreen — adding", () => {
  beforeEach(() => {
    mockGetTravelDocuments.mockResolvedValue([])
    mockGetShuttleVehicles.mockResolvedValue([])
  })

  it("keeps the document form and says why when the server refuses the new document", async () => {
    mockCreateTravelDocument.mockRejectedValue(new Error("This trip can no longer be changed."))
    const { findByText, getByLabelText, findByPlaceholderText, findByTestId } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText("No travel documents yet")
    await fireEvent.press(getByLabelText("Add travel document"))
    await fireEvent.changeText(await findByPlaceholderText("Name (e.g. Ferry booking)"), "Hostel booking")

    await fireEvent.press(await findByTestId("document-add-submit"))

    expect(await findByText("This trip can no longer be changed.")).toBeTruthy()
    expect(await findByTestId("document-add-submit")).toBeTruthy()
  })

  it("closes the document form on Cancel without sending anything", async () => {
    const { findByText, getByLabelText, findByPlaceholderText, queryByPlaceholderText } = await render(
      <LogisticsScreen />,
      { wrapper: WithCachedSurfaces },
    )
    await findByText("No travel documents yet")
    await fireEvent.press(getByLabelText("Add travel document"))
    await findByPlaceholderText("Name (e.g. Ferry booking)")

    await fireEvent.press(await findByText("Cancel"))

    expect(queryByPlaceholderText("Name (e.g. Ferry booking)")).toBeNull()
    expect(mockCreateTravelDocument).not.toHaveBeenCalled()
  })

  it("adds a vehicle and shows it as the server now lists it", async () => {
    mockCreateShuttleVehicle.mockResolvedValue(undefined)
    mockGetShuttleVehicles.mockResolvedValueOnce([]).mockResolvedValue([
      { id: "veh-new", arrangedById: "m-leader", vehicleDescription: "Silver van", passengers: [] },
    ])
    const { findByText, getByLabelText, findByPlaceholderText, findByTestId, queryByTestId } = await render(
      <LogisticsScreen />,
      { wrapper: WithCachedSurfaces },
    )
    await findByText("No vehicles yet")
    await fireEvent.press(getByLabelText("Add vehicle"))
    await fireEvent.changeText(await findByPlaceholderText("Vehicle (e.g. Silver van)"), "Silver van")

    await fireEvent.press(await findByTestId("vehicle-add-submit"))

    expect(await findByText("Silver van")).toBeTruthy()
    expect(mockCreateShuttleVehicle).toHaveBeenCalledWith(
      "trip-1",
      expect.objectContaining({ vehicleDescription: "Silver van" }),
    )
    expect(queryByTestId("vehicle-add-submit")).toBeNull()
  })

  it("keeps the vehicle form and says why when the server refuses the new vehicle", async () => {
    mockCreateShuttleVehicle.mockRejectedValue(new Error("Only members can add a vehicle."))
    const { findByText, getByLabelText, findByPlaceholderText, findByTestId } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText("No vehicles yet")
    await fireEvent.press(getByLabelText("Add vehicle"))
    await fireEvent.changeText(await findByPlaceholderText("Vehicle (e.g. Silver van)"), "Silver van")

    await fireEvent.press(await findByTestId("vehicle-add-submit"))

    expect(await findByText("Only members can add a vehicle.")).toBeTruthy()
    expect(await findByTestId("vehicle-add-submit")).toBeTruthy()
  })

  it("closes the vehicle form on Cancel without sending anything", async () => {
    const { findByText, getByLabelText, findByPlaceholderText, queryByPlaceholderText } = await render(
      <LogisticsScreen />,
      { wrapper: WithCachedSurfaces },
    )
    await findByText("No vehicles yet")
    await fireEvent.press(getByLabelText("Add vehicle"))
    await findByPlaceholderText("Vehicle (e.g. Silver van)")

    await fireEvent.press(await findByText("Cancel"))

    expect(queryByPlaceholderText("Vehicle (e.g. Silver van)")).toBeNull()
    expect(mockCreateShuttleVehicle).not.toHaveBeenCalled()
  })
})

describe("LogisticsScreen — riding in a vehicle", () => {
  const CREW = { id: "m-crew", role: "crew", user: { id: "crew-1", name: "Cri", surname: "Crew" } }
  const VAN = {
    id: "veh-1",
    arrangedById: "m-leader",
    vehicleDescription: "Silver van",
    driverName: "Lea",
    seatsAvailable: 2,
    passengers: [] as { tripMemberId: string }[],
  }

  beforeEach(() => {
    mockGetSession.mockResolvedValue({ userId: "crew-1" })
    mockGetTrip.mockResolvedValue({ id: "trip-1", travellers: [LEADER, CREW] })
    mockGetTravelDocuments.mockResolvedValue([])
  })

  it("joins a vehicle and shows the paddler among its passengers", async () => {
    mockAddPassenger.mockResolvedValue(undefined)
    mockGetShuttleVehicles
      .mockResolvedValueOnce([VAN])
      .mockResolvedValue([{ ...VAN, passengers: [{ tripMemberId: "m-crew" }] }])
    const { findByText, queryByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.press(await findByText("Join"))

    expect(await findByText("Cri Crew")).toBeTruthy()
    expect(mockAddPassenger).toHaveBeenCalledWith("veh-1", "m-crew")
    expect(queryByText("Join")).toBeNull()
  })

  it("says why the join failed", async () => {
    mockAddPassenger.mockRejectedValue(new Error("The vehicle is full."))
    mockGetShuttleVehicles.mockResolvedValue([VAN])
    const { findByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    await fireEvent.press(await findByText("Join"))

    expect(await findByText("The vehicle is full.")).toBeTruthy()
  })

  it("offers no Join on a full vehicle", async () => {
    mockGetShuttleVehicles.mockResolvedValue([
      { ...VAN, seatsAvailable: 1, passengers: [{ tripMemberId: "m-leader" }] },
    ])
    const { findByText, queryByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Lea Der")).toBeTruthy()
    expect(queryByText("Join")).toBeNull()
  })

  it("lets a passenger leave, and takes them off the vehicle", async () => {
    mockRemovePassenger.mockResolvedValue(undefined)
    mockGetShuttleVehicles
      .mockResolvedValueOnce([{ ...VAN, passengers: [{ tripMemberId: "m-crew" }] }])
      .mockResolvedValue([VAN])
    const { findByText, queryByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Cri Crew")

    await fireEvent.press(await findByText(" ✕"))

    expect(await findByText("Join")).toBeTruthy()
    expect(mockRemovePassenger).toHaveBeenCalledWith("veh-1", "m-crew")
    expect(queryByText("Cri Crew")).toBeNull()
  })

  it("says why leaving failed, and keeps the paddler on the vehicle", async () => {
    mockRemovePassenger.mockRejectedValue(new Error("Could not leave the vehicle."))
    mockGetShuttleVehicles.mockResolvedValue([{ ...VAN, passengers: [{ tripMemberId: "m-crew" }] }])
    const { findByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })
    await findByText("Cri Crew")

    await fireEvent.press(await findByText(" ✕"))

    expect(await findByText("Could not leave the vehicle.")).toBeTruthy()
    expect(await findByText("Cri Crew")).toBeTruthy()
  })

  it("offers a crew member no way to take someone else off a vehicle", async () => {
    mockGetShuttleVehicles.mockResolvedValue([{ ...VAN, passengers: [{ tripMemberId: "m-leader" }] }])
    const { findByText, queryByText } = await render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })

    expect(await findByText("Lea Der")).toBeTruthy()
    expect(queryByText(" ✕")).toBeNull()
  })
})

describe("LogisticsScreen — what a saved document holds", () => {
  const FERRY = {
    id: "doc-1",
    type: "transport",
    name: "Ferry booking",
    ownerId: "leader-1",
    url: "https://ferries.example/booking/123",
    notes: "Gate closes 30 minutes before departure.",
    attachmentPath: "trip-1/doc-1/ferry-permit.pdf",
  }

  async function renderWith(documents: object[]) {
    mockGetTravelDocuments.mockResolvedValue(documents)
    mockGetShuttleVehicles.mockResolvedValue([])
    return render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })
  }

  it("shows the booking link and the notes that were saved with it", async () => {
    const { findByText } = await renderWith([FERRY])

    expect(await findByText("https://ferries.example/booking/123")).toBeTruthy()
    expect(await findByText("Gate closes 30 minutes before departure.")).toBeTruthy()
  })

  it("opens the booking link in the phone's browser", async () => {
    const { findByText } = await renderWith([FERRY])

    await fireEvent.press(await findByText("https://ferries.example/booking/123"))

    expect(Linking.openURL).toHaveBeenCalledWith("https://ferries.example/booking/123")
  })

  // The field is free text, so what a paddler pasted may be any scheme: only a web address is
  // something to hand to the phone, the rest is shown and left alone.
  it("shows a link that is not a web address without making it something to tap", async () => {
    const { findByText } = await renderWith([{ ...FERRY, url: "tel:+34123456789" }])

    await fireEvent.press(await findByText("tel:+34123456789"))

    expect(Linking.openURL).not.toHaveBeenCalled()
  })

  it("lists the attached file by name and opens it when it is pressed", async () => {
    const { findByLabelText } = await renderWith([FERRY])

    await fireEvent.press(await findByLabelText("Open ferry-permit.pdf"))

    await waitFor(() => expect(mockOpenAttachment).toHaveBeenCalledWith("doc-1", "trip-1/doc-1/ferry-permit.pdf"))
  })

  it("says why the file did not open instead of failing silently", async () => {
    mockOpenAttachment.mockRejectedValue(new Error("No app on this phone can open this file."))
    const { findByLabelText, findByText } = await renderWith([FERRY])

    await fireEvent.press(await findByLabelText("Open ferry-permit.pdf"))

    expect(await findByText("No app on this phone can open this file.")).toBeTruthy()
  })

  it("shows the day a document is for", async () => {
    const { findByText } = await renderWith([{ ...FERRY, date: "2026-07-14" }])

    expect(await findByText(formatDayDate("2026-07-14"))).toBeTruthy()
  })

  it("shows how long a document without a day of its own is valid", async () => {
    const { findByText } = await renderWith([{ ...FERRY, expiryDate: "2026-12-31" }])

    expect(await findByText(`until ${formatDayDate("2026-12-31")}`)).toBeTruthy()
  })

  it("shows a document with nothing but a name as it always did", async () => {
    const { findByText, queryByLabelText } = await renderWith([
      { id: "doc-2", type: "permit", name: "Park permit", ownerId: "leader-1" },
    ])

    await findByText("Park permit")

    expect(queryByLabelText(/^Open /)).toBeNull()
  })
})

describe("LogisticsScreen — a document's attached file", () => {
  const PICKED = { uri: "file:///cache/permit.pdf", name: "permit.pdf", mimeType: "application/pdf" }
  const BARE = { id: "doc-1", type: "permit", name: "Park permit", ownerId: "leader-1" }
  const ATTACHED = { ...BARE, attachmentPath: "trip-1/doc-1/old.pdf" }

  async function renderWith(documents: object[]) {
    mockGetTravelDocuments.mockResolvedValue(documents)
    mockGetShuttleVehicles.mockResolvedValue([])
    return render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })
  }

  it("keeps the file's controls out of the card while it is only being read", async () => {
    const { findByLabelText, queryByLabelText } = await renderWith([ATTACHED])
    await findByLabelText("Open old.pdf")

    expect(queryByLabelText("Replace the file on Park permit")).toBeNull()
    expect(queryByLabelText("Remove the file from Park permit")).toBeNull()
  })

  it("offers no attaching to a card that is only being read", async () => {
    const { findByText, queryByLabelText } = await renderWith([BARE])
    await findByText("Park permit")

    expect(queryByLabelText("Attach a file to Park permit")).toBeNull()
  })

  it("attaches the chosen file and shows it on the card", async () => {
    mockPickAttachment.mockResolvedValue(PICKED)
    mockUploadAttachment.mockResolvedValue({ ...BARE, attachmentPath: "trip-1/doc-1/permit.pdf" })
    const { findByLabelText, findByText } = await renderWith([BARE])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByLabelText("Attach a file to Park permit"))

    expect(await findByLabelText("Replace the file on Park permit")).toBeTruthy()
    expect(mockUploadAttachment).toHaveBeenCalledWith("doc-1", PICKED)
    expect(await findByText("permit.pdf")).toBeTruthy()
  })

  it("changes nothing when the paddler backs out of the picker", async () => {
    mockPickAttachment.mockResolvedValue(null)
    const { findByLabelText } = await renderWith([BARE])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByLabelText("Attach a file to Park permit"))

    await waitFor(() => expect(mockPickAttachment).toHaveBeenCalled())
    expect(mockUploadAttachment).not.toHaveBeenCalled()
  })

  it("says why a file was refused before it is sent", async () => {
    mockPickAttachment.mockRejectedValue(new Error("Only PDF and Word files can be attached."))
    const { findByLabelText, findByText } = await renderWith([BARE])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByLabelText("Attach a file to Park permit"))

    expect(await findByText("Only PDF and Word files can be attached.")).toBeTruthy()
    expect(mockUploadAttachment).not.toHaveBeenCalled()
  })

  it("says why the server refused the upload, and keeps the card as it was", async () => {
    mockPickAttachment.mockResolvedValue(PICKED)
    mockUploadAttachment.mockRejectedValue(new Error("This document can no longer be edited."))
    const { findByLabelText, findByText, queryByLabelText } = await renderWith([BARE])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByLabelText("Attach a file to Park permit"))

    expect(await findByText("This document can no longer be edited.")).toBeTruthy()
    expect(queryByLabelText("Replace the file on Park permit")).toBeNull()
  })

  it("replaces a file that is already attached", async () => {
    mockPickAttachment.mockResolvedValue(PICKED)
    mockUploadAttachment.mockResolvedValue({ ...BARE, attachmentPath: "trip-1/doc-1/permit.pdf" })
    const { findByLabelText, findByText, queryByText } = await renderWith([ATTACHED])
    await fireEvent.press(await findByLabelText("Edit Park permit"))
    await findByText("old.pdf")

    await fireEvent.press(await findByLabelText("Replace the file on Park permit"))

    expect(await findByText("permit.pdf")).toBeTruthy()
    expect(queryByText("old.pdf")).toBeNull()
  })

  it("removes the file after the paddler confirms", async () => {
    const { findByLabelText, queryByText } = await renderWith([ATTACHED])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByLabelText("Remove the file from Park permit"))

    await waitFor(() => expect(mockDeleteAttachment).toHaveBeenCalledWith("doc-1"))
    await waitFor(() => expect(queryByText("old.pdf")).toBeNull())
    expect(Alert.alert).toHaveBeenCalledWith("Remove old.pdf?", expect.any(String), expect.any(Array))
  })

  it("keeps the file when the paddler does not confirm", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined)
    const { findByLabelText, findByText } = await renderWith([ATTACHED])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByLabelText("Remove the file from Park permit"))

    expect(mockDeleteAttachment).not.toHaveBeenCalled()
    expect(await findByText("old.pdf")).toBeTruthy()
  })

  // A document belongs to whoever added it, and to the trip's leader.
  it("offers a crew member no way to change someone else's document", async () => {
    mockGetSession.mockResolvedValue({ userId: "crew-1" })
    mockGetTrip.mockResolvedValue({
      id: "trip-1",
      travellers: [LEADER, { id: "m-crew", role: "crew", user: { id: "crew-1", name: "Cri", surname: "Crew" } }],
    })
    const { findByLabelText, queryByLabelText } = await renderWith([ATTACHED])
    await findByLabelText("Open old.pdf")

    expect(queryByLabelText("Edit Park permit")).toBeNull()
  })
})

describe("LogisticsScreen — editing a document", () => {
  const PERMIT = {
    id: "doc-1",
    type: "permit",
    name: "Park permit",
    ownerId: "leader-1",
    confirmationNumber: "PX-123",
  }

  async function renderWith(documents: object[]) {
    mockGetTravelDocuments.mockResolvedValue(documents)
    mockGetShuttleVehicles.mockResolvedValue([])
    return render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })
  }

  // With the keyboard open, a tap on Save must reach Save: by default the first tap on a
  // scroll view only dismisses the keyboard, and the save is never sent.
  it("lets Save take the first tap while the keyboard is open", async () => {
    const { root, findByText } = await renderWith([PERMIT])

    await findByText("Park permit")

    expect(root?.queryAll((node) => node.props.keyboardShouldPersistTaps === "handled").length).toBeGreaterThan(0)
  })

  it("turns the card into its form with one pencil, and Save and Cancel at the form's foot", async () => {
    const { findByLabelText, findByDisplayValue, findByTestId, queryByLabelText } = await renderWith([PERMIT])

    await fireEvent.press(await findByLabelText("Edit Park permit"))

    expect(await findByDisplayValue("PX-123")).toBeTruthy()
    expect(await findByTestId("document-doc-1-save")).toBeTruthy()
    expect(await findByTestId("document-doc-1-cancel")).toBeTruthy()
    expect(queryByLabelText("Edit Park permit")).toBeNull()
  })

  it("saves the changes and shows the document as the server now holds it", async () => {
    mockUpdateTravelDocument.mockResolvedValue({ ...PERMIT, name: "Marine park permit" })
    const { findByLabelText, findByDisplayValue, findByTestId, findByText, queryByTestId } = await renderWith([PERMIT])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.changeText(await findByDisplayValue("Park permit"), "Marine park permit")
    await fireEvent.press(await findByTestId("document-doc-1-save"))

    expect(await findByText("Marine park permit")).toBeTruthy()
    expect(mockUpdateTravelDocument).toHaveBeenCalledWith(
      "doc-1",
      expect.objectContaining({ type: "permit", name: "Marine park permit", confirmationNumber: "PX-123" }),
    )
    expect(queryByTestId("document-doc-1-save")).toBeNull()
  })

  it("keeps the form and says why when the server refuses the change", async () => {
    mockUpdateTravelDocument.mockRejectedValue(new Error("This document can no longer be edited."))
    const { findByLabelText, findByTestId, findByText } = await renderWith([PERMIT])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByTestId("document-doc-1-save"))

    expect(await findByText("This document can no longer be edited.")).toBeTruthy()
    expect(await findByTestId("document-doc-1-save")).toBeTruthy()
  })

  it("leaves the document as it was on Cancel", async () => {
    const { findByLabelText, findByDisplayValue, findByTestId, findByText } = await renderWith([PERMIT])
    await fireEvent.press(await findByLabelText("Edit Park permit"))
    await fireEvent.changeText(await findByDisplayValue("Park permit"), "Elsewhere")

    await fireEvent.press(await findByTestId("document-doc-1-cancel"))

    expect(mockUpdateTravelDocument).not.toHaveBeenCalled()
    expect(await findByText("Park permit")).toBeTruthy()
  })

  it("keeps Delete inside the form, and removes the card once it is confirmed", async () => {
    mockDeleteTravelDocument.mockResolvedValue(undefined)
    const { findByLabelText, findByTestId, queryByTestId, queryByText } = await renderWith([PERMIT])
    expect(queryByTestId("document-doc-1-delete")).toBeNull()
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByTestId("document-doc-1-delete"))

    await waitFor(() => expect(mockDeleteTravelDocument).toHaveBeenCalledWith("doc-1"))
    await waitFor(() => expect(queryByText("Park permit")).toBeNull())
    expect(Alert.alert).toHaveBeenCalledWith("Delete Park permit?", expect.any(String), expect.any(Array))
  })

  it("keeps the document when the delete is not confirmed", async () => {
    jest.spyOn(Alert, "alert").mockImplementation(() => undefined)
    const { findByLabelText, findByTestId, findByText } = await renderWith([PERMIT])
    await fireEvent.press(await findByLabelText("Edit Park permit"))

    await fireEvent.press(await findByTestId("document-doc-1-delete"))

    expect(mockDeleteTravelDocument).not.toHaveBeenCalled()
    expect(await findByText("Park permit")).toBeTruthy()
  })
})

describe("LogisticsScreen — editing a shuttle vehicle", () => {
  const VAN = {
    id: "veh-1",
    arrangedById: "m-leader",
    vehicleDescription: "Silver van",
    driverName: "Lea",
    seatsAvailable: 4,
    kayakSpots: 2,
    passengers: [],
  }
  const CREW = { id: "m-crew", role: "crew", user: { id: "crew-1", name: "Cri", surname: "Crew" } }

  async function renderWith(vehicles: object[]) {
    mockGetTravelDocuments.mockResolvedValue([])
    mockGetShuttleVehicles.mockResolvedValue(vehicles)
    return render(<LogisticsScreen />, { wrapper: WithCachedSurfaces })
  }

  it("is read-only until the pencil is pressed, with Delete inside the form and not on the card", async () => {
    const { findByLabelText, findByTestId, queryByTestId, findByDisplayValue } = await renderWith([VAN])
    expect(queryByTestId("vehicle-veh-1-delete")).toBeNull()

    await fireEvent.press(await findByLabelText("Edit Silver van"))

    expect(await findByDisplayValue("Lea")).toBeTruthy()
    expect(await findByTestId("vehicle-veh-1-delete")).toBeTruthy()
  })

  it("offers the pencil to the leader and to whoever arranged the vehicle, and to no one else", async () => {
    mockGetSession.mockResolvedValue({ userId: "crew-1" })
    mockGetTrip.mockResolvedValue({ id: "trip-1", travellers: [LEADER, CREW] })
    const { findByText, queryByLabelText } = await renderWith([VAN])
    await findByText("Driver: Lea")

    expect(queryByLabelText("Edit Silver van")).toBeNull()
  })

  it("saves the change and shows the vehicle as the server now holds it", async () => {
    mockUpdateShuttleVehicle.mockResolvedValue(undefined)
    mockGetShuttleVehicles
      .mockResolvedValueOnce([VAN])
      .mockResolvedValue([{ ...VAN, driverName: "Lea Der" }])
    mockGetTravelDocuments.mockResolvedValue([])
    const { findByLabelText, findByDisplayValue, findByTestId, findByText } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await fireEvent.press(await findByLabelText("Edit Silver van"))

    await fireEvent.changeText(await findByDisplayValue("Lea"), "Lea Der")
    await fireEvent.press(await findByTestId("vehicle-veh-1-save"))

    expect(await findByText("Driver: Lea Der")).toBeTruthy()
    expect(mockUpdateShuttleVehicle).toHaveBeenCalledWith(
      "veh-1",
      expect.objectContaining({ vehicleDescription: "Silver van", driverName: "Lea Der", seatsAvailable: 4 }),
    )
  })

  it("keeps the form and says why when the server refuses the change", async () => {
    mockUpdateShuttleVehicle.mockRejectedValue(new Error("Only the leader can change this."))
    const { findByLabelText, findByTestId, findByText } = await renderWith([VAN])
    await fireEvent.press(await findByLabelText("Edit Silver van"))

    await fireEvent.press(await findByTestId("vehicle-veh-1-save"))

    expect(await findByText("Only the leader can change this.")).toBeTruthy()
    expect(await findByTestId("vehicle-veh-1-save")).toBeTruthy()
  })

  it("removes the card once Delete is confirmed", async () => {
    mockDeleteShuttleVehicle.mockResolvedValue(undefined)
    const { findByLabelText, findByTestId, queryByText } = await renderWith([VAN])
    await fireEvent.press(await findByLabelText("Edit Silver van"))

    await fireEvent.press(await findByTestId("vehicle-veh-1-delete"))

    await waitFor(() => expect(mockDeleteShuttleVehicle).toHaveBeenCalledWith("veh-1"))
    await waitFor(() => expect(queryByText("Driver: Lea")).toBeNull())
    expect(Alert.alert).toHaveBeenCalledWith("Delete Silver van?", expect.any(String), expect.any(Array))
  })

  it("keeps Join on the card, since joining is not an edit of the vehicle", async () => {
    mockGetSession.mockResolvedValue({ userId: "crew-1" })
    mockGetTrip.mockResolvedValue({ id: "trip-1", travellers: [LEADER, CREW] })
    const { findByText } = await renderWith([VAN])

    expect(await findByText("Join")).toBeTruthy()
  })
})

describe("LogisticsScreen — offline", () => {
  const CACHED = {
    documents: [
      { id: "doc-1", ownerId: "leader-1", type: "permit", name: "National park permit" },
    ],
    vehicles: [
      {
        id: "veh-1",
        arrangedById: "m-leader",
        driverName: "Lea",
        seatsAvailable: 4,
        kayakSpots: 2,
        passengers: [],
      },
    ],
  }

  // "Which van am I in, and where is the pickup" is asked on departure
  // morning — exactly when signal is thinnest.
  it("falls back to the cached documents and vehicles, with their age", async () => {
    mockGetTravelDocuments.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
    mockLoadLogisticsCache.mockResolvedValue(CACHED)
    mockReadCachedAt.mockResolvedValue(new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString())

    const { findByText, getByText, queryByText } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("National park permit")).toBeTruthy()
    expect(getByText("Driver: Lea")).toBeTruthy()
    expect(getByText("Last synced 2 days ago.")).toBeTruthy()
    expect(queryByText("Logistics needs a connection.")).toBeNull()
  })

  // Adding, deleting, joining and leaving all need the server.
  it("offers no mutation while showing the cached logistics", async () => {
    mockGetTravelDocuments.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
    mockLoadLogisticsCache.mockResolvedValue(CACHED)

    const { findByText, queryByLabelText, queryByText } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText("National park permit")

    expect(queryByLabelText("Add travel document")).toBeNull()
    expect(queryByLabelText("Edit National park permit")).toBeNull()
    expect(queryByLabelText("Attach a file to National park permit")).toBeNull()
    expect(queryByText("Join")).toBeNull()
  })

  // The file sits behind a signed link the server issues on request, so offline it is named but
  // cannot be opened; the link and notes were cached with the document and still read.
  it("names the attached file without offering to open it, and keeps the saved notes", async () => {
    mockGetTravelDocuments.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))
    mockLoadLogisticsCache.mockResolvedValue({
      ...CACHED,
      documents: [
        {
          ...CACHED.documents[0],
          notes: "Bring the original.",
          attachmentPath: "trip-1/doc-1/permit.pdf",
        },
      ],
    })

    const { findByText, getByText, queryByLabelText } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })
    await findByText("National park permit")

    expect(getByText("Bring the original.")).toBeTruthy()
    expect(getByText("permit.pdf")).toBeTruthy()
    expect(queryByLabelText("Open permit.pdf")).toBeNull()
  })

  it("leaves the network error to the banner", async () => {
    mockGetTravelDocuments.mockRejectedValue(new Error(OFFLINE_ERROR_MESSAGE))

    const { findByText, queryByText } = await render(<LogisticsScreen />, {
      wrapper: WithCachedSurfaces,
    })

    expect(await findByText("Logistics needs a connection.")).toBeTruthy()
    expect(queryByText(OFFLINE_ERROR_MESSAGE)).toBeNull()
  })
})
