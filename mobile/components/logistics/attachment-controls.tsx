import { PaperclipIcon, RefreshCwIcon, XIcon } from "lucide-react-native"
import { useState } from "react"
import { Alert } from "react-native"

import type { TravelDocument } from "@shared/dtos/travel-document"
import { lightTokens, palette } from "@shared/tokens"
import { attachmentFileName } from "@shared/travel-documents/attachment"

import { Button } from "@mobile/components/ui/button"
import { Label } from "@mobile/components/ui/label"
import { Row, Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { deleteTravelDocumentAttachment, uploadTravelDocumentAttachment } from "@mobile/lib/logistics/actions"
import { pickAttachment } from "@mobile/lib/logistics/pick-attachment"

// Changing a document's file, in the form of the card that edits the document (M43). Unlike the
// card's other fields these act at once, as on web: the file is sent, or removed, as soon as it is
// chosen, not when the card is saved, and `onChanged` hands the screen the document as it now is.
export function AttachmentControls({
  document,
  onChanged,
}: {
  document: TravelDocument
  onChanged: (document: TravelDocument) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { id, name, attachmentPath } = document
  const fileName = attachmentPath ? attachmentFileName(attachmentPath) : null
  if (!id) return null

  // One place for the busy flag and the message every action on the file shares.
  async function run(failureMessage: string, action: () => Promise<void>) {
    setError(null)
    setBusy(true)
    try {
      await action()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : failureMessage)
    } finally {
      setBusy(false)
    }
  }

  function pickAndUpload(documentId: string) {
    void run("The file could not be attached.", async () => {
      const file = await pickAttachment()
      if (!file) return
      onChanged(await uploadTravelDocumentAttachment(documentId, file))
    })
  }

  function confirmRemoval(documentId: string, removedName: string) {
    Alert.alert(`Remove ${removedName}?`, "The file is deleted from this document for everyone on the trip.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () =>
          void run("The file could not be removed.", async () => {
            await deleteTravelDocumentAttachment(documentId)
            onChanged({ ...document, attachmentPath: null })
          }),
      },
    ])
  }

  return (
    <Stack className="gap-1.5">
      <Label>File</Label>
      {fileName ? (
        <Row className="items-center gap-1">
          <PaperclipIcon size={12} color={palette.ocean500} />
          <Text className="flex-1 text-sm" numberOfLines={1}>
            {fileName}
          </Text>
          <Button
            variant="ghost"
            size="icon-sm"
            accessibilityLabel={`Replace the file on ${name}`}
            disabled={busy}
            onPress={() => pickAndUpload(id)}
          >
            <RefreshCwIcon size={14} color={palette.ocean700} />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            accessibilityLabel={`Remove the file from ${name}`}
            disabled={busy}
            onPress={() => confirmRemoval(id, fileName)}
          >
            <XIcon size={14} color={lightTokens.destructive} />
          </Button>
        </Row>
      ) : (
        <Row className="justify-start">
          <Button
            variant="outline"
            size="sm"
            accessibilityLabel={`Attach a file to ${name}`}
            disabled={busy}
            onPress={() => pickAndUpload(id)}
          >
            <PaperclipIcon size={14} color={palette.ocean700} />
            <Text className="text-xs">Attach file</Text>
          </Button>
        </Row>
      )}
      {error && <Text className="text-xs text-destructive">{error}</Text>}
    </Stack>
  )
}
