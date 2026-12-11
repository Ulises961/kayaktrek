import { Stack as RouterStack, useLocalSearchParams, useRouter } from "expo-router"
import { Trash2Icon } from "lucide-react-native"
import { useCallback, useEffect, useState } from "react"
import { ActivityIndicator, Alert } from "react-native"

import type { Log, LogFields } from "@shared/dtos/log"
import { lightTokens } from "@shared/tokens"

import { LogForm } from "@mobile/components/logs/log-form"
import { Button } from "@mobile/components/ui/button"
import { Row, Screen } from "@mobile/components/ui/layout"
import { OfflineNotice } from "@mobile/components/ui/offline-notice"
import { Text } from "@mobile/components/ui/text"
import { getSession } from "@mobile/lib/auth/session"
import { CACHE_KEY, readCachedAt } from "@mobile/lib/db/cache-freshness"
import { loadCachedLog } from "@mobile/lib/db/logs-cache"
import { getLog } from "@mobile/lib/logs/actions"
import { deleteLogAnywhere, updateLogAnywhere } from "@mobile/lib/logs/offline-logs"

const header = <RouterStack.Screen options={{ title: "Edit log" }} />

type Editable = { initial: Partial<Log>; fromCache: boolean }

// The owner's edit form for a log, opened from the pencil on its card (M45): the fields
// scroll, Save is pinned at the foot, and Delete log ends the fields. Without signal the
// paddler's own cached log is still editable and the change is queued (M9d WP8).
export default function LogEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const [editable, setEditable] = useState<Editable | null>(null)
  const [notOwner, setNotOwner] = useState(false)
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [session, log] = await Promise.all([getSession(), getLog(id)])
      if (!session?.userId || log.userId !== session.userId) {
        setNotOwner(true)
        return
      }
      setEditable({ initial: log, fromCache: false })
    } catch (err) {
      const cached = await loadCachedLog(id)
      if (cached?.kind === "mine") {
        setEditable({
          initial: {
            date: cached.date,
            hours: cached.hours ?? undefined,
            distance: cached.distance ?? undefined,
            avgSea: cached.avgSea ?? undefined,
          },
          fromCache: true,
        })
        setCachedAt(await readCachedAt(CACHE_KEY.logs))
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
      }
    }
  }, [id])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  async function handleUpdate(fields: LogFields) {
    setSubmitting(true)
    setError(null)
    try {
      // The cached card holds no notes, so from the cache notes are sent only when typed
      // here: an empty box must not blank the notes the server already has.
      const { notes, ...rest } = fields
      // Queued rather than sent when there is no signal (M9d); the global notice says so.
      await updateLogAnywhere(id, editable?.fromCache && !notes ? rest : fields)
      router.back()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update log.")
    } finally {
      setSubmitting(false)
    }
  }

  async function handleDelete() {
    setSubmitting(true)
    setError(null)
    try {
      await deleteLogAnywhere(id)
      // To the list: back would land on the card of a log that no longer exists.
      router.dismissTo("/logs")
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete log.")
      setSubmitting(false)
    }
  }

  function confirmDelete() {
    Alert.alert("Delete this log?", "This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => void handleDelete() },
    ])
  }

  if (notOwner) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center p-6">
        {header}
        <Text className="text-center text-muted-foreground">
          Only the paddler who logged this can edit it.
        </Text>
      </Screen>
    )
  }

  if (!editable) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center p-6">
        {header}
        {error ? <Text className="text-center text-muted-foreground">{error}</Text> : <ActivityIndicator />}
      </Screen>
    )
  }

  return (
    <LogForm
      initial={editable.initial}
      submitLabel="Save changes"
      submitting={submitting}
      error={error}
      onSubmit={(fields) => void handleUpdate(fields)}
      before={
        <>
          {header}
          {editable.fromCache && (
            <OfflineNotice cachedAt={cachedAt} onRetry={() => void load()}>
              Changes are saved here and sent when you have signal. Notes need a connection to
              show.
            </OfflineNotice>
          )}
        </>
      }
    >
      {/* A labelled destructive action in its outline form: red border and label, so it reads
          as destructive without competing with the pinned Save. The Alert.alert confirm (M9k)
          is what guards it. */}
      <Row className="justify-end border-t border-border pt-4">
        <Button
          variant="destructive-outline"
          size="sm"
          disabled={submitting}
          onPress={confirmDelete}
          icon={<Trash2Icon size={14} color={lightTokens.destructive} />}
        >
          Delete log
        </Button>
      </Row>
    </LogForm>
  )
}
