import { LinkIcon, PaperclipIcon, RefreshCwIcon, XIcon } from "lucide-react-native"
import { useState } from "react"
import { Alert, Linking, Pressable } from "react-native"

import type { TravelDocument } from "@shared/dtos/travel-document"
import { attachmentFileName } from "@shared/travel-documents/attachment"
import { lightTokens, palette } from "@shared/tokens"

import { Button } from "@mobile/components/ui/button"
import { Row, Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { deleteTravelDocumentAttachment, uploadTravelDocumentAttachment } from "@mobile/lib/logistics/actions"
import { openAttachment } from "@mobile/lib/logistics/open-attachment"
import { pickAttachment } from "@mobile/lib/logistics/pick-attachment"

// The link is free text, so only a web address is handed to the phone; anything else (a phone
// number, an app's own scheme) is shown as typed and left alone.
function isWebAddress(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

// What a travel document holds beyond its name, type and dates: the booking link, the notes and
// the attached file (M43). The file sits behind a signed link the server issues on request, so
// while the screen shows its offline copy `online` is false: the file is named and cannot be
// opened, attached, replaced or removed. `canManageAttachment` is the document's owner or the
// trip's leader, who are the ones the server lets change it; `onChanged` hands the screen the
// document as it now is.
export function DocumentDetails({
  document,
  online,
  canManageAttachment,
  onChanged,
}: {
  document: TravelDocument
  online: boolean
  canManageAttachment: boolean
  onChanged: (document: TravelDocument) => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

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

  const { id, name, url, notes, attachmentPath } = document
  const fileName = attachmentPath ? attachmentFileName(attachmentPath) : null
  const canManage = online && canManageAttachment && !!id

  if (!url && !notes && !attachmentPath && !canManage) return null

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
    <Stack className="gap-1 pt-1">
      {url && (
        <Row className="items-center gap-1">
          <LinkIcon size={12} color={palette.ocean500} />
          {isWebAddress(url) ? (
            <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)} className="flex-1">
              <Text className="text-xs text-primary underline" numberOfLines={1}>
                {url}
              </Text>
            </Pressable>
          ) : (
            <Text className="flex-1 text-xs text-muted-foreground" numberOfLines={1}>
              {url}
            </Text>
          )}
        </Row>
      )}
      {notes && <Text className="text-xs text-muted-foreground">{notes}</Text>}
      {fileName && attachmentPath && (
        <Row className="items-center gap-1">
          <PaperclipIcon size={12} color={palette.ocean500} />
          {online && id ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${fileName}`}
              disabled={busy}
              onPress={() => void run("The file could not be opened.", () => openAttachment(id, attachmentPath))}
              className={`flex-1 ${busy ? "opacity-50" : ""}`}
            >
              <Text className="text-xs text-primary underline" numberOfLines={1}>
                {fileName}
              </Text>
            </Pressable>
          ) : (
            <Text className="flex-1 text-xs text-muted-foreground" numberOfLines={1}>
              {fileName}
            </Text>
          )}
          {canManage && id && (
            <>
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
            </>
          )}
        </Row>
      )}
      {!attachmentPath && canManage && id && (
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
