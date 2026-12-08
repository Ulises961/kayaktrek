import * as DocumentPicker from "expo-document-picker"

import { MAX_ATTACHMENT_BYTES } from "../attachment-types"
import { pickAttachment } from "../pick-attachment"

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }))

const mockPick = DocumentPicker.getDocumentAsync as jest.Mock

function picked(asset: { name: string; mimeType?: string; size?: number }) {
  return { canceled: false, assets: [{ uri: `file:///cache/DocumentPicker/${asset.name}`, ...asset }] }
}

beforeEach(() => {
  mockPick.mockReset()
})

describe("pickAttachment", () => {
  it("offers only the types the server accepts, copied into the app's own cache so they can be sent", async () => {
    mockPick.mockResolvedValue({ canceled: true, assets: null })

    await pickAttachment()

    expect(mockPick).toHaveBeenCalledWith({
      type: [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ],
      copyToCacheDirectory: true,
      multiple: false,
    })
  })

  it("returns nothing when the paddler backs out of the picker", async () => {
    mockPick.mockResolvedValue({ canceled: true, assets: null })

    expect(await pickAttachment()).toBeNull()
  })

  it("returns the chosen file with its name and type", async () => {
    mockPick.mockResolvedValue(picked({ name: "permit.pdf", mimeType: "application/pdf", size: 2048 }))

    expect(await pickAttachment()).toEqual({
      uri: "file:///cache/DocumentPicker/permit.pdf",
      name: "permit.pdf",
      mimeType: "application/pdf",
    })
  })

  // Android hands over "application/octet-stream" for files from some providers; the name still
  // says what the file is, and the type must be one the server accepts.
  it("takes the type from the name when the provider gives none that is usable", async () => {
    mockPick.mockResolvedValue(picked({ name: "Policy.DOCX", mimeType: "application/octet-stream" }))

    expect(await pickAttachment()).toEqual(
      expect.objectContaining({
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    )
  })

  it("refuses a file the server would refuse, before sending it", async () => {
    mockPick.mockResolvedValue(picked({ name: "scan.pdf", mimeType: "application/pdf", size: MAX_ATTACHMENT_BYTES + 1 }))

    await expect(pickAttachment()).rejects.toThrow("That file is over 10 MB, the most a document can hold.")
  })

  it("refuses a type that is neither PDF nor Word", async () => {
    mockPick.mockResolvedValue(picked({ name: "holiday.jpg", mimeType: "image/jpeg", size: 1000 }))

    await expect(pickAttachment()).rejects.toThrow("Only PDF and Word files can be attached.")
  })
})
