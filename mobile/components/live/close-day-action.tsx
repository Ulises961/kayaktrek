import { useState } from "react"
import { Alert } from "react-native"

import { formatDayDate } from "@shared/utils/date"

import { Button } from "@mobile/components/ui/button"
import { Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"
import { closeDay } from "@mobile/lib/live/actions"

type Outcome = { kind: "closed" | "refused"; text: string }

// The leader's close-day action (M8 on web), for the day chosen on the map: turns that day's shared
// positions into an expedition log for every crew member. Needs the server, so it is not queued; a
// refusal shows the server's own reason (the trip is not under way, or has no day on that date).
export function CloseDayAction({ tripId, dayNumber, date }: { tripId: string; dayNumber: number; date: string }) {
  const [pending, setPending] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)

  async function run() {
    setPending(true)
    setOutcome(null)
    try {
      const closed = await closeDay(tripId, date)
      setOutcome({ kind: "closed", text: `${formatDayDate(closed.date)} closed. Logs are being generated.` })
    } catch (error) {
      setOutcome({ kind: "refused", text: error instanceof Error ? error.message : "The day could not be closed." })
    } finally {
      setPending(false)
    }
  }

  function confirm() {
    Alert.alert(
      `Close day ${dayNumber}?`,
      `Generates an expedition log for every crew member from the positions shared on ${formatDayDate(date)}. Everyone can still fill in the details afterwards.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Close day", onPress: () => void run() },
      ],
    )
  }

  return (
    <Stack className="gap-2">
      {outcome && (
        <Text className={outcome.kind === "refused" ? "text-sm text-destructive" : "text-base"}>{outcome.text}</Text>
      )}
      <Button variant="live" disabled={pending} onPress={confirm}>
        {`Close day ${dayNumber}`}
      </Button>
    </Stack>
  )
}
