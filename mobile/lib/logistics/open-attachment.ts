import { File, Paths } from "expo-file-system"
import * as IntentLauncher from "expo-intent-launcher"

import { apiGet } from "../api/client"

// What the backend accepts as a document attachment (Services/storage_service.py's
// ALLOWED_DOCUMENT_MIMES), by extension. The type goes to Android with the file so its chooser lists
// the apps that can actually open it; a file with an unknown extension is passed on without one.
const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}

// FLAG_GRANT_READ_URI_PERMISSION: the viewer is given this one file, not the app's storage.
const GRANT_READ_URI_PERMISSION = 1

/** The stored path is `<trip>/<document>/<name>`; the name is what the paddler uploaded. */
export function attachmentFileName(attachmentPath: string): string {
  return attachmentPath.split("/").pop() ?? attachmentPath
}

function mimeTypeOf(fileName: string): string | undefined {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? ""
  return MIME_BY_EXTENSION[extension]
}

// Opens a travel document's attachment in whichever app the paddler picks. The file lives in private
// storage behind a short-lived signed link, so it is fetched to the phone's cache first and then
// shared by a content URI with Android's own "open with" chooser, which also remembers a default.
// Needs a connection (the signed link is asked of the server each time, and nothing is kept).
export async function openAttachment(documentId: string, attachmentPath: string): Promise<void> {
  const { url } = await apiGet<{ url: string }>(`/api/travel-document/${documentId}/attachment`)

  const fileName = attachmentFileName(attachmentPath)
  const destination = new File(Paths.cache, fileName)
  if (destination.exists) destination.delete()

  let file: File
  try {
    file = await File.downloadFileAsync(url, destination)
  } catch {
    throw new Error("The file could not be downloaded.")
  }

  try {
    await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
      data: file.contentUri,
      type: mimeTypeOf(fileName),
      flags: GRANT_READ_URI_PERMISSION,
    })
  } catch {
    throw new Error("No app on this phone can open this file.")
  }
}
