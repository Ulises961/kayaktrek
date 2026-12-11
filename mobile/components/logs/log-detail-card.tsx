import { ClockIcon, RouteIcon, WavesIcon } from "lucide-react-native"

import type { Log, LogFields } from "@shared/dtos/log"
import { palette } from "@shared/tokens"
import { formatDayDate } from "@shared/utils/date"
import { beaufortLabel } from "@shared/weather/beaufort"

import { EditableCard } from "../ui/editable-card"
import { Row } from "../ui/layout"
import { Text } from "../ui/text"
import { LogEditFields } from "./log-form"

type LogSummary = Pick<Log, "date" | "hours" | "distance" | "avgSea"> & { notes?: string | null }

// A log as its own screen shows it (M45): an EditableCard, read-only until the owner's pencil
// turns it into its form in place, with Delete, Cancel and Save at the form's foot, as on the
// trip's cards (M43). Without `onSave` (someone else's log) it is only read.
export function LogDetailCard({
  log,
  onSave,
  onDelete,
}: {
  log: LogSummary
  onSave?: (fields: LogFields) => Promise<void>
  onDelete?: () => Promise<void>
}) {
  return (
    <EditableCard
      testID="log"
      title={formatDayDate(log.date)}
      editLabel="Edit log"
      canEdit={!!onSave}
      form={
        onSave && (
          <LogEditFields
            initial={{
              date: log.date,
              hours: log.hours ?? undefined,
              distance: log.distance ?? undefined,
              avgSea: log.avgSea ?? undefined,
              notes: log.notes ?? undefined,
            }}
            onSave={onSave}
          />
        )
      }
      onDelete={onDelete}
      deleteLabel="Delete log"
      deleteConfirmation={{ title: "Delete this log?", message: "This can't be undone." }}
    >
      <Row className="flex-wrap gap-x-3 gap-y-1">
        {log.hours != null && (
          <Row className="items-center gap-1">
            <ClockIcon size={12} color={palette.ocean500} />
            <Text className="text-[11px] tabular-nums text-muted-foreground">{log.hours.toFixed(1)}h</Text>
          </Row>
        )}
        {log.distance != null && (
          <Row className="items-center gap-1">
            <RouteIcon size={12} color={palette.ocean500} />
            <Text className="text-[11px] tabular-nums text-muted-foreground">{log.distance.toFixed(1)} km</Text>
          </Row>
        )}
        {log.avgSea != null && (
          <Row className="items-center gap-1">
            <WavesIcon size={12} color={palette.ocean500} />
            <Text className="text-[11px] text-muted-foreground">
              B{log.avgSea} · {beaufortLabel(log.avgSea)}
            </Text>
          </Row>
        )}
      </Row>
      {log.notes ? <Text className="pt-2 text-sm text-foreground">{log.notes}</Text> : null}
    </EditableCard>
  )
}
