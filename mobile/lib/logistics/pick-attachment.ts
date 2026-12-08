import * as DocumentPicker from "expo-document-picker"

import type { AttachmentFile } from "./actions"
import { ATTACHMENT_MIME_TYPES, MAX_ATTACHMENT_BYTES, mimeTypeOf } from "./attachment-types"

// Lets the paddler choose a PDF or Word file with Android's own file picker, and checks it against
// what the server will take (type and size) so a refusal comes before a slow upload, not after.
// Null when they back out. The file is copied into the app's cache, which is what lets the upload
// read it later, even after a token refresh retry.
export async function pickAttachment(): Promise<AttachmentFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ATTACHMENT_MIME_TYPES,
    copyToCacheDirectory: true,
    multiple: false,
  })
  if (result.canceled) return null

  const asset = result.assets[0]
  if (asset.size !== undefined && asset.size > MAX_ATTACHMENT_BYTES) {
    throw new Error("That file is over 10 MB, the most a document can hold.")
  }

  // A provider's own type is trusted only when it is one the server accepts; otherwise the name decides.
  const providerType = asset.mimeType && ATTACHMENT_MIME_TYPES.includes(asset.mimeType) ? asset.mimeType : undefined
  const mimeType = providerType ?? mimeTypeOf(asset.name)
  if (!mimeType) throw new Error("Only PDF and Word files can be attached.")

  return { uri: asset.uri, name: asset.name, mimeType }
}
