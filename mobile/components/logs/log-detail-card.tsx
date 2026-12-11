import { ClockIcon, PencilIcon, RouteIcon, WavesIcon } from "lucide-react-native"

import type { Log } from "@shared/dtos/log"
import { lightTokens, palette } from "@shared/tokens"
import { formatDayDate } from "@shared/utils/date"
import { beaufortLabel } from "@shared/weather/beaufort"

import { Button } from "../ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card"
import { Row } from "../ui/layout"
import { Text } from "../ui/text"

type LogSummary = Pick<Log, "date" | "hours" | "distance" | "avgSea"> & { notes?: string | null }

// A log's detail, read-only on its card (M45), as every other record's detail is. The
// owner's pencil sits in the card's corner and opens the edit form on its own screen: the
// same place the pencil has on the trip's cards (M43).
export function LogDetailCard({ log, onEdit }: { log: LogSummary; onEdit?: () => void }) {
  return (
    <Card testID="log-detail-card">
      <CardHeader>
        <Row className="justify-between">
          <CardTitle className="flex-1">{formatDayDate(log.date)}</CardTitle>
          {onEdit && (
            <Button
              variant="ghost"
              size="icon-sm"
              accessibilityLabel="Edit log"
              onPress={onEdit}
              icon={<PencilIcon size={16} color={lightTokens.mutedForeground} />}
            />
          )}
        </Row>
      </CardHeader>
      <CardContent className="gap-3">
        <Row className="flex-wrap gap-x-3 gap-y-1">
          {log.hours != null && (
            <Row className="items-center gap-1">
              <ClockIcon size={12} color={palette.ocean500} />
              <Text className="text-[11px] tabular-nums text-muted-foreground">
                {log.hours.toFixed(1)}h
              </Text>
            </Row>
          )}
          {log.distance != null && (
            <Row className="items-center gap-1">
              <RouteIcon size={12} color={palette.ocean500} />
              <Text className="text-[11px] tabular-nums text-muted-foreground">
                {log.distance.toFixed(1)} km
              </Text>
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
        {log.notes ? <Text className="text-sm text-foreground">{log.notes}</Text> : null}
      </CardContent>
    </Card>
  )
}
