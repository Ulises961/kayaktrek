// The stored path is `<trip>/<document>/<name>`; the name is what the paddler uploaded. Web and
// mobile both show it on the document's card.
export function attachmentFileName(attachmentPath: string): string {
  return attachmentPath.slice(attachmentPath.lastIndexOf("/") + 1)
}
