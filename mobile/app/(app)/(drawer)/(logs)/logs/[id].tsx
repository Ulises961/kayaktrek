import { Stack as RouterStack, useFocusEffect, useLocalSearchParams, useRouter } from "expo-router"
import { useCallback, useState } from "react"
import { ActivityIndicator, ScrollView } from "react-native"

import type { Log, LogFields } from "@shared/dtos/log"

import { LogDetailCard } from "@mobile/components/logs/log-detail-card"
import { Button } from "@mobile/components/ui/button"
import { Screen } from "@mobile/components/ui/layout"
import { OfflineNotice } from "@mobile/components/ui/offline-notice"
import { Text } from "@mobile/components/ui/text"
import { getSession } from "@mobile/lib/auth/session"
import { CACHE_KEY, readCachedAt } from "@mobile/lib/db/cache-freshness"
import { loadCachedLog } from "@mobile/lib/db/logs-cache"
import { endorseLog, getLog, unendorseLog } from "@mobile/lib/logs/actions"
import { deleteLogAnywhere, updateLogAnywhere } from "@mobile/lib/logs/offline-logs"

const header = <RouterStack.Screen options={{ title: "Log" }} />

// A log, opened from the list onto its card (M45). The owner's pencil turns the card into its
// form in place; someone else's log offers the endorse toggle under it. Without signal the
// paddler's own cached log is still editable and the change is queued (M9d WP8).
export default function LogScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const router = useRouter()
  const [log, setLog] = useState<Log | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // A cached log is card data only, no notes and no endorsers, so it is kept as its own
  // state rather than faked into a Log.
  const [cachedLog, setCachedLog] = useState<Awaited<ReturnType<typeof loadCachedLog>>>(null)
  const [cachedAt, setCachedAt] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const [session, fetchedLog] = await Promise.all([getSession(), getLog(id)])
      setUserId(session?.userId ?? null)
      setLog(fetchedLog)
      setCachedLog(null)
    } catch (err) {
      const cached = await loadCachedLog(id)
      if (cached) {
        setCachedLog(cached)
        setCachedAt(await readCachedAt(CACHE_KEY.logs))
      } else {
        setError(err instanceof Error ? err.message : "Something went wrong. Please try again.")
      }
    }
  }, [id])

  useFocusEffect(
    useCallback(() => {
      void load()
    }, [load]),
  )

  // Throws on failure: the card shows why and keeps its form. Queued rather than sent when
  // there is no signal (M9d); the global notice says so.
  async function save(fields: LogFields) {
    // The cached card holds no notes, so from the cache notes are sent only when typed: an
    // empty box must not blank the notes the server already has.
    const { notes, ...rest } = fields
    await updateLogAnywhere(id, cachedLog && !notes ? rest : fields)
    await load()
  }

  async function remove() {
    await deleteLogAnywhere(id)
    // To the list: there is no log left to show here.
    router.dismissTo("/logs")
  }

  async function handleToggleEndorsement(isEndorsedByMe: boolean) {
    setSubmitting(true)
    setError(null)
    try {
      if (isEndorsedByMe) await unendorseLog(id)
      else await endorseLog(id)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update endorsement.")
    } finally {
      setSubmitting(false)
    }
  }

  if (cachedLog) {
    const isMine = cachedLog.kind === "mine"
    return (
      <Screen edges={["bottom"]}>
        {header}
        <ScrollView contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          <OfflineNotice cachedAt={cachedAt} onRetry={() => void load()}>
            {/* M9d WP8: the paddler's own log stays editable offline; the edit is queued. */}
            {isMine
              ? "Edits are saved here and sent when you have signal. Notes and endorsements need a connection to show."
              : "Notes, endorsements, and editing need a connection."}
          </OfflineNotice>
          <LogDetailCard
            log={cachedLog}
            onSave={isMine ? save : undefined}
            onDelete={isMine ? remove : undefined}
          />
        </ScrollView>
      </Screen>
    )
  }

  if (!log && !error) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center">
        {header}
        <ActivityIndicator />
      </Screen>
    )
  }

  if (!log) {
    return (
      <Screen edges={["bottom"]} className="items-center justify-center gap-4 p-6">
        {header}
        <Text className="text-center text-muted-foreground">{error}</Text>
      </Screen>
    )
  }

  const isOwner = !!userId && log.userId === userId
  const isEndorsedByMe = !!userId && (log.endorsers ?? []).some((e) => e.id === userId)

  return (
    <Screen edges={["bottom"]}>
      {header}
      <ScrollView contentContainerClassName="gap-4 p-4" keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <LogDetailCard log={log} onSave={isOwner ? save : undefined} onDelete={isOwner ? remove : undefined} />
        {error && <Text className="text-sm text-destructive">{error}</Text>}
        {!isOwner && (
          <Button
            disabled={submitting}
            variant={isEndorsedByMe ? "outline" : "default"}
            onPress={() => void handleToggleEndorsement(isEndorsedByMe)}
          >
            {isEndorsedByMe ? "Withdraw endorsement" : "Endorse this log"}
          </Button>
        )}
      </ScrollView>
    </Screen>
  )
}
