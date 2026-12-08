import { apiDelete, apiUpload } from "../../api/client"
import { deleteTravelDocumentAttachment, uploadTravelDocumentAttachment } from "../actions"

jest.mock("../../api/client", () => ({ apiUpload: jest.fn(), apiDelete: jest.fn(), apiGet: jest.fn(), apiPost: jest.fn(), apiPatch: jest.fn() }))

const mockApiUpload = apiUpload as jest.Mock
const mockApiDelete = apiDelete as jest.Mock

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
    expect(append).toHaveBeenCalledWith("file", { uri: FILE.uri, name: FILE.name, type: FILE.mimeType })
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
