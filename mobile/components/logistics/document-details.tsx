import { LinkIcon, PaperclipIcon } from "lucide-react-native"
import { useState } from "react"
import { Linking, Pressable } from "react-native"

import type { TravelDocument } from "@shared/dtos/travel-document"
import { palette } from "@shared/tokens"

import { Row, Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { attachmentFileName, openAttachment } from "@mobile/lib/logistics/open-attachment"

// The link is free text, so only a web address is handed to the phone; anything else (a phone
// number, an app's own scheme) is shown as typed and left alone.
function isWebAddress(url: string): boolean {
  return /^https?:\/\//i.test(url)
}

// What a travel document holds beyond its name, type and dates: the booking link, the notes and
// the attached file (M43). `canOpenAttachment` is false while the screen shows its offline copy:
// the file sits behind a signed link the server issues on request, so it is named and not opened.
export function DocumentDetails({
  document,
  canOpenAttachment,
}: {
  document: TravelDocument
  canOpenAttachment: boolean
}) {
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function open(documentId: string, attachmentPath: string) {
    setError(null)
    setOpening(true)
    try {
      await openAttachment(documentId, attachmentPath)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The file could not be opened.")
    } finally {
      setOpening(false)
    }
  }

  const { id, url, notes, attachmentPath } = document
  if (!url && !notes && !attachmentPath) return null

  const fileName = attachmentPath ? attachmentFileName(attachmentPath) : null

  return (
    <Stack className="gap-1 pt-1">
      {url && (
        <Row className="items-center gap-1">
          <LinkIcon size={12} color={palette.ocean500} />
          {isWebAddress(url) ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL(url)}
              className="flex-1"
            >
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
          {canOpenAttachment && id ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${fileName}`}
              disabled={opening}
              onPress={() => void open(id, attachmentPath)}
              className={`flex-1 ${opening ? "opacity-50" : ""}`}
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
        </Row>
      )}
      {error && <Text className="text-xs text-destructive">{error}</Text>}
    </Stack>
  )
}
