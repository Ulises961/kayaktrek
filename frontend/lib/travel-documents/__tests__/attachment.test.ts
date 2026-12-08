import { describe, it, expect } from "vitest"
import { attachmentFileName } from "../attachment"

describe("attachmentFileName", () => {
  it("is the last part of the stored path, which is the name the file was uploaded under", () => {
    expect(attachmentFileName("trips/abc/doc1/ferry-permit.pdf")).toBe("ferry-permit.pdf")
    expect(attachmentFileName("plain.docx")).toBe("plain.docx")
  })
})
