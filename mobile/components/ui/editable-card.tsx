import { PencilIcon, TrashIcon } from "lucide-react-native"
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react"
import { Alert } from "react-native"
import { ZodError } from "zod"

import { lightTokens, palette } from "@shared/tokens"

import { Button } from "./button"
import { Card, CardContent, CardTitle } from "./card"
import { Row, Stack } from "./layout"
import { Text } from "./text"

type Save = () => Promise<void>

// What the card's own Save button calls: the form in it keeps its fields, and tells the card, on
// every render, what saving them means.
const RegisterSave = createContext<((save: Save | null) => void) | null>(null)

/**
 * Called by the form an `EditableCard` shows while it is being edited. `save` validates what the
 * form holds and sends it, and throws, with a message a person can read, when it cannot.
 */
export function useEditableSave(save: Save) {
  const register = useContext(RegisterSave)
  if (!register) throw new Error("useEditableSave belongs in the form of an EditableCard.")

  useEffect(() => {
    register(save)
    return () => register(null)
  })
}

/** A failure as a person can read it: a schema's own first message, an error's message, or `fallback`. */
export function readableFailure(error: unknown, fallback: string): string {
  if (error instanceof ZodError) return error.issues[0]?.message ?? fallback
  return error instanceof Error ? error.message : fallback
}

/**
 * The one shape of a card whose content can be changed (M43). It is read-only until someone who
 * may edit presses its single pencil; it then turns into its form in place, and the pencil gives
 * way to one row at the foot of the form: Delete on the left, if the content can be deleted, and
 * Cancel and Save on the right. The title's corner holds the pencil alone, so a badge on the line
 * under the title never competes with the form's controls for room. The
 * card owns that frame, the saving state, the error line and the delete question; a tab supplies
 * the fields (`form`), what saving them means (`useEditableSave`) and what deleting means.
 *
 * `canEdit` is who may edit, and when; `editBlockedNote` is why the pencil is withheld from
 * someone who may (no connection), shown instead of it. A link to another screen is not an edit
 * and does not belong on this card.
 *
 * A card with no `form` has nothing to save, only something to delete: its edit mode offers
 * Delete and Done. `saveLabel`, `deleteLabel` and `deleteConfirmation.confirm` name what the
 * buttons do when Save and Delete would be too vague ("Record departure", "Remove from trip").
 */
export function EditableCard({
  testID,
  title,
  leading,
  accessory,
  editLabel,
  canEdit,
  editBlockedNote,
  children,
  footer,
  form,
  saveLabel = "Save",
  onDelete,
  deleteLabel = "Delete",
  deleteConfirmation,
}: {
  /** Prefix of the controls' test ids: `-edit`, `-save`, `-cancel`, `-delete`, `-actions` and `-error`. */
  testID: string
  title: string
  /** Shown before the title: an avatar, for example. */
  leading?: ReactNode
  /** Shown on its own line under the title, clear of the pencil: a badge, for example. */
  accessory?: ReactNode
  /** The pencil's accessibility label: what it edits. */
  editLabel: string
  canEdit: boolean
  editBlockedNote?: string
  /** What the card shows while it is read. */
  children: ReactNode
  /** Actions on the thing the card is about, under its content. Shown only while it is read. */
  footer?: ReactNode
  /** The fields, shown while it is edited. They call `useEditableSave`. None: nothing to save. */
  form?: ReactNode
  saveLabel?: string
  onDelete?: () => Promise<void>
  deleteLabel?: string
  /** The question asked before deleting; `confirm` is its destructive answer ("Delete" by default). */
  deleteConfirmation?: { title: string; message: string; confirm?: string }
}) {
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saveSlot = useRef<Save | null>(null)
  const registerSave = (save: Save | null) => {
    saveSlot.current = save
  }

  async function run(action: Save, fallback: string) {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await action()
      setEditing(false)
    } catch (caught) {
      setError(readableFailure(caught, fallback))
    } finally {
      setBusy(false)
    }
  }

  async function saveRegisteredForm() {
    const save = saveSlot.current
    if (!save) throw new Error("This card's form never called useEditableSave, so there is nothing to save.")
    await save()
  }

  function cancel() {
    setEditing(false)
    setError(null)
  }

  function askToDelete() {
    if (!onDelete || !deleteConfirmation) return
    Alert.alert(deleteConfirmation.title, deleteConfirmation.message, [
      { text: "Cancel", style: "cancel" },
      {
        text: deleteConfirmation.confirm ?? "Delete",
        style: "destructive",
        onPress: () => void run(onDelete, "Couldn't delete it."),
      },
    ])
  }

  return (
    <Card>
      <Stack className="gap-1.5 pb-3">
        <Row className="items-center justify-between gap-2">
          {leading}
          <CardTitle className="flex-1" numberOfLines={1}>
            {title}
          </CardTitle>
          <Row className="items-center gap-2" testID={`${testID}-corner`}>
            {!editing && canEdit && !editBlockedNote && (
              <Button
                variant="ghost"
                size="icon-sm"
                onPress={() => setEditing(true)}
                accessibilityLabel={editLabel}
                icon={<PencilIcon size={16} color={palette.ocean700} />}
                testID={`${testID}-edit`}
              />
            )}
          </Row>
        </Row>
        {accessory && <Row className="items-center gap-2">{accessory}</Row>}
      </Stack>
      <CardContent>
        {editing ? (
          <Stack className="gap-4">
            {form && <RegisterSave.Provider value={registerSave}>{form}</RegisterSave.Provider>}
            {error && (
              <Text className="text-sm text-destructive" testID={`${testID}-error`}>
                {error}
              </Text>
            )}
            <Row className="flex-wrap items-center gap-2" testID={`${testID}-actions`}>
              {onDelete && deleteConfirmation && (
                <Button
                  variant="destructive-outline"
                  size="sm"
                  disabled={busy}
                  onPress={askToDelete}
                  icon={<TrashIcon size={14} color={lightTokens.destructive} />}
                  testID={`${testID}-delete`}
                >
                  {deleteLabel}
                </Button>
              )}
              <Row className="ml-auto items-center gap-2">
                <Button variant="outline" size="sm" disabled={busy} onPress={cancel} testID={`${testID}-cancel`}>
                  {form ? "Cancel" : "Done"}
                </Button>
                {form && (
                  <Button
                    size="sm"
                    disabled={busy}
                    onPress={() => void run(saveRegisteredForm, "Couldn't save the changes.")}
                    testID={`${testID}-save`}
                  >
                    {busy ? "Saving…" : saveLabel}
                  </Button>
                )}
              </Row>
            </Row>
          </Stack>
        ) : (
          <>
            {children}
            {canEdit && editBlockedNote && (
              <Text className="text-xs text-muted-foreground">{editBlockedNote}</Text>
            )}
            {footer}
          </>
        )}
      </CardContent>
    </Card>
  )
}
