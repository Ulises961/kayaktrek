import type { TravelDocument, TravelDocumentFields } from "@shared/dtos/travel-document"
import { formatDayDate } from "@shared/utils/date"

import { Badge } from "@mobile/components/ui/badge"
import { EditableCard } from "@mobile/components/ui/editable-card"
import { Text } from "@mobile/components/ui/text"
import { deleteTravelDocument, updateTravelDocument } from "@mobile/lib/logistics/actions"
import { DOCUMENT_TYPE_LABEL } from "@mobile/lib/logistics/document-type-labels"

import { AttachmentControls } from "./attachment-controls"
import { DocumentDetails } from "./document-details"
import { DocumentEditFields } from "./document-form"

// A travel document as the Logistics tab shows it (M43): read-only, with the pencil of an
// EditableCard for whoever may change it (its owner, or the trip's leader: `canManage`). The
// pencil needs a connection, as the file and every change go to the server; while the screen
// shows its offline copy (`online` is false) the card is simply read. Delete is in the form.
// `onChanged` hands the screen the document as the server now holds it, `onDeleted` its id.
export function DocumentCard({
  document,
  online,
  canManage,
  onChanged,
  onDeleted,
}: {
  document: TravelDocument
  online: boolean
  canManage: boolean
  onChanged: (document: TravelDocument) => void
  onDeleted: (documentId: string) => void
}) {
  const { id, name, type, date, expiryDate, confirmationNumber } = document

  async function save(fields: TravelDocumentFields) {
    if (!id) return
    onChanged(await updateTravelDocument(id, fields))
  }

  async function remove() {
    if (!id) return
    await deleteTravelDocument(id)
    onDeleted(id)
  }

  return (
    <EditableCard
      testID={`document-${id}`}
      title={name}
      accessory={<Badge variant="outline">{DOCUMENT_TYPE_LABEL[type]}</Badge>}
      editLabel={`Edit ${name}`}
      canEdit={canManage && online && !!id}
      form={
        <>
          <DocumentEditFields document={document} onSave={save} />
          <AttachmentControls document={document} onChanged={onChanged} />
        </>
      }
      onDelete={remove}
      deleteConfirmation={{
        title: `Delete ${name}?`,
        message: "The document and its file are deleted for everyone on the trip.",
      }}
    >
      {(date || expiryDate) && (
        <Text className="text-xs text-muted-foreground">
          {date ? formatDayDate(date) : `until ${formatDayDate(expiryDate!)}`}
        </Text>
      )}
      {confirmationNumber && <Text className="text-xs text-muted-foreground">Confirmation: {confirmationNumber}</Text>}
      <DocumentDetails document={document} online={online} />
    </EditableCard>
  )
}
