// What the backend accepts as a document attachment (Services/storage_service.py's
// ALLOWED_DOCUMENT_MIMES and MAX_DOCUMENT_SIZE), by extension. The picker offers only these, and the
// viewer chooser is given the type so it lists the apps that can open the file.
export const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

export const ATTACHMENT_MIME_TYPES: string[] = Object.values(MIME_BY_EXTENSION)

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

/** The accepted type a file name's extension stands for, or undefined for anything else. */
export function mimeTypeOf(fileName: string): string | undefined {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? ""
  return MIME_BY_EXTENSION[extension]
}
