import { File } from "expo-file-system"
import { convertFormDataAsync } from "expo/src/winter/fetch/convertFormData"

import { apiDelete, apiPatch, apiUpload } from "../../api/client"
import { deleteTravelDocumentAttachment, updateTravelDocument, uploadTravelDocumentAttachment } from "../actions"

jest.mock("../../api/client", () => ({ apiUpload: jest.fn(), apiDelete: jest.fn(), apiGet: jest.fn(), apiPost: jest.fn(), apiPatch: jest.fn() }))
// The picked file is read from the app's cache; here it holds a few bytes of a PDF.
jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({
    bytes: async () => new TextEncoder().encode("%PDF-1.4 permit"),
  })),
}))

const mockFile = File as unknown as jest.Mock
const mockApiUpload = apiUpload as jest.Mock
const mockApiDelete = apiDelete as jest.Mock
const mockApiPatch = apiPatch as jest.Mock

const DOCUMENT_ID = "01998e2a-0000-7000-8000-000000000001"
const FILE = { uri: "file:///cache/DocumentPicker/permit.pdf", name: "permit.pdf", mimeType: "application/pdf" }

const SAVED = {
  id: DOCUMENT_ID,
  type: "permit",
  name: "Park permit",
  attachmentPath: "trip-1/doc-1/permit.pdf",
}

describe("uploadTravelDocumentAttachment", () => {
  it("posts the file as the form's 'file' part and returns the document as the server now holds it", async () => {
    mockApiUpload.mockResolvedValue(SAVED)
    // The runtime's FormData turns a native file part into text when read back, so what is
    // appended is what is checked.
    const append = jest.spyOn(FormData.prototype, "append")

    const document = await uploadTravelDocumentAttachment(DOCUMENT_ID, FILE)

    expect(document.attachmentPath).toBe("trip-1/doc-1/permit.pdf")
    const [path, form] = mockApiUpload.mock.calls[0]
    expect(path).toBe(`/api/travel-document/${DOCUMENT_ID}/attachment`)
    expect(form).toBeInstanceOf(FormData)
    expect(append).toHaveBeenCalledWith("file", expect.objectContaining({ name: FILE.name, type: FILE.mimeType }))
    append.mockRestore()
  })

  // Expo replaces the global fetch, and its form encoder refuses React Native's `{ uri, name, type }`
  // part ("Unsupported FormDataPart implementation"), which the API client reported as "could not
  // reach the server". The part has to carry its own bytes, so it is run through Expo's own encoder.
  it("hands the form a part Expo's fetch can encode, with the file's name, type and bytes", async () => {
    mockApiUpload.mockResolvedValue(SAVED)
    const append = jest.spyOn(FormData.prototype, "append")

    await uploadTravelDocumentAttachment(DOCUMENT_ID, FILE)

    const part = append.mock.calls[0][1]
    const { body } = await convertFormDataAsync({ entries: () => [["file", part]] } as unknown as FormData, "BOUNDARY")
    const encoded = new TextDecoder().decode(body)
    expect(encoded).toContain('content-disposition: form-data; name="file"; filename="permit.pdf"')
    expect(encoded).toContain("content-type: application/pdf")
    expect(encoded).toContain("%PDF-1.4 permit")
    expect(mockFile).toHaveBeenCalledWith(FILE.uri)
    append.mockRestore()
  })

  it("lets the server's refusal through, so the screen can show its reason", async () => {
    mockApiUpload.mockRejectedValue(new Error("File exceeds the 10 MB limit."))

    await expect(uploadTravelDocumentAttachment(DOCUMENT_ID, FILE)).rejects.toThrow("File exceeds the 10 MB limit.")
  })

  it("rejects a response that is not a travel document at the boundary", async () => {
    mockApiUpload.mockResolvedValue({ unexpected: true })

    await expect(uploadTravelDocumentAttachment(DOCUMENT_ID, FILE)).rejects.toThrow()
  })
})

describe("updateTravelDocument", () => {
  it("patches the fields and returns the document as the server now holds it", async () => {
    mockApiPatch.mockResolvedValue({ ...SAVED, name: "Marine park permit" })

    const document = await updateTravelDocument(DOCUMENT_ID, { name: "Marine park permit" })

    expect(mockApiPatch).toHaveBeenCalledWith(`/api/travel-document/${DOCUMENT_ID}`, { name: "Marine park permit" })
    expect(document.name).toBe("Marine park permit")
  })

  it("lets the server's refusal through, so the card can show its reason", async () => {
    mockApiPatch.mockRejectedValue(new Error("This document can no longer be edited."))

    await expect(updateTravelDocument(DOCUMENT_ID, { name: "x" })).rejects.toThrow(
      "This document can no longer be edited.",
    )
  })

  it("rejects a response that is not a travel document at the boundary", async () => {
    mockApiPatch.mockResolvedValue({ unexpected: true })

    await expect(updateTravelDocument(DOCUMENT_ID, { name: "x" })).rejects.toThrow()
  })
})

describe("deleteTravelDocumentAttachment", () => {
  it("asks the server to remove the file", async () => {
    mockApiDelete.mockResolvedValue(undefined)

    await deleteTravelDocumentAttachment(DOCUMENT_ID)

    expect(mockApiDelete).toHaveBeenCalledWith(`/api/travel-document/${DOCUMENT_ID}/attachment`)
  })

  it("lets a refusal through", async () => {
    mockApiDelete.mockRejectedValue(new Error("Document has no attachment"))

    await expect(deleteTravelDocumentAttachment(DOCUMENT_ID)).rejects.toThrow("Document has no attachment")
  })
})
