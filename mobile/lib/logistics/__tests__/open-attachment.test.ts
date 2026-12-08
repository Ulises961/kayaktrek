import * as IntentLauncher from "expo-intent-launcher"

import { apiGet } from "../../api/client"
import { attachmentFileName, openAttachment } from "../open-attachment"

jest.mock("../../api/client", () => ({ apiGet: jest.fn() }))
jest.mock("expo-intent-launcher", () => ({ startActivityAsync: jest.fn() }))
jest.mock("expo-file-system", () => {
  const downloads: { url: string; destination: string }[] = []
  class MockFile {
    uri: string
    constructor(...parts: string[]) {
      this.uri = `file:///cache/${parts[parts.length - 1]}`
    }
    get exists() {
      return false
    }
    get contentUri() {
      return `content://provider/${this.uri.split("/").pop()}`
    }
    delete() {}
    static downloadFileAsync = jest.fn(async (url: string, destination: MockFile) => {
      downloads.push({ url, destination: destination.uri })
      return destination
    })
  }
  return { File: MockFile, Paths: { cache: "cache" }, __downloads: downloads }
})

const mockApiGet = apiGet as jest.Mock
const mockStartActivity = IntentLauncher.startActivityAsync as jest.Mock
const { File: MockFile } = jest.requireMock("expo-file-system")

const DOCUMENT_ID = "doc-1"
const KEY = "trip-1/doc-1/ferry-permit.pdf"

beforeEach(() => {
  jest.clearAllMocks()
  mockApiGet.mockResolvedValue({ url: "https://files.example/signed?token=abc" })
  mockStartActivity.mockResolvedValue({ resultCode: 0 })
})

describe("attachmentFileName", () => {
  it("is the last part of the stored path, which is the name the file was uploaded under", () => {
    expect(attachmentFileName(KEY)).toBe("ferry-permit.pdf")
    expect(attachmentFileName("plain.docx")).toBe("plain.docx")
  })
})

describe("openAttachment", () => {
  it("downloads the file the server signs a link for and hands it to Android's own viewer chooser", async () => {
    await openAttachment(DOCUMENT_ID, KEY)

    expect(mockApiGet).toHaveBeenCalledWith(`/api/travel-document/${DOCUMENT_ID}/attachment`)
    expect(MockFile.downloadFileAsync).toHaveBeenCalledWith(
      "https://files.example/signed?token=abc",
      expect.objectContaining({ uri: "file:///cache/ferry-permit.pdf" }),
    )
    expect(mockStartActivity).toHaveBeenCalledWith("android.intent.action.VIEW", {
      data: "content://provider/ferry-permit.pdf",
      type: "application/pdf",
      flags: 1,
    })
  })

  it.each([
    ["permit.doc", "application/msword"],
    [
      "permit.docx",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ],
  ])("names the type of a %s so the chooser lists the apps that can open it", async (name, mime) => {
    await openAttachment(DOCUMENT_ID, `trip/doc/${name}`)

    expect(mockStartActivity).toHaveBeenCalledWith(
      "android.intent.action.VIEW",
      expect.objectContaining({ type: mime }),
    )
  })

  it("says so when the server refuses the link, without downloading anything", async () => {
    mockApiGet.mockRejectedValue(new Error("Document has no attachment"))

    await expect(openAttachment(DOCUMENT_ID, KEY)).rejects.toThrow("Document has no attachment")

    expect(MockFile.downloadFileAsync).not.toHaveBeenCalled()
    expect(mockStartActivity).not.toHaveBeenCalled()
  })

  it("says the file could not be downloaded, rather than the raw transport error", async () => {
    MockFile.downloadFileAsync.mockRejectedValueOnce(new Error("java.net.UnknownHostException: files.example"))

    await expect(openAttachment(DOCUMENT_ID, KEY)).rejects.toThrow("The file could not be downloaded.")

    expect(mockStartActivity).not.toHaveBeenCalled()
  })

  it("says so when no app on the phone can open the file", async () => {
    mockStartActivity.mockRejectedValue(new Error("No Activity found to handle Intent"))

    await expect(openAttachment(DOCUMENT_ID, KEY)).rejects.toThrow(
      "No app on this phone can open this file.",
    )
  })
})
