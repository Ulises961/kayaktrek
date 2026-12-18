import { Waves } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { ScrollView } from "react-native-gesture-handler";

import type { SeaState } from "@shared/dtos/sea";
import { lightTokens, palette } from "@shared/tokens";
import { formatHour, hasWaveForecast, hourOf } from "@shared/weather/hourly";
import { waveHeightSeverity } from "@shared/weather/beaufort";

import { Row, Stack } from "../ui/layout";
import { Text } from "../ui/text";
import { DirectionArrow } from "./direction-arrow";

// Matches web's SeaGrid severity coloring (sea-grid.tsx's waveSeverityStyles).
const WAVE_COLOR: Record<ReturnType<typeof waveHeightSeverity>, string> = {
  calm: "#15803d",
  moderate: "#b45309",
  rough: "#c2410c",
  high: "#b91c1c",
};

// M9l WP4: adapts web's SeaGrid (frontend/components/weather/sea-grid.tsx)
// content onto a horizontal ScrollView — see WeatherHourGrid's own comment for
// why (no embla-carousel-react equivalent). M35 WP3 added web's hour selection
// (`selectedHour` + `onHourChange`) so the swell overlay can be drawn for the
// hour a paddler picks; without `onHourChange` the cards are plain display.
export function SeaHourGrid({
  states,
  selectedHour = null,
  onHourChange,
}: {
  states: SeaState[];
  selectedHour?: number | null;
  onHourChange?: (hour: number) => void;
}) {
  if (states.length === 0) return null;

  // A lake has no marine forecast: every hour is empty, so say so once rather than
  // drawing a row of dashes.
  if (!hasWaveForecast(states)) {
    return (
      <Stack className="gap-2">
        <Text className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          Sea &amp; swell
        </Text>
        <Text className="text-xs text-muted-foreground">
          No wave forecast for this area.
        </Text>
      </Stack>
    );
  }

  return (
    <Stack className="gap-2">
      <Text className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        Sea &amp; swell
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <Row className="gap-1.5">
          {states.map((s) => {
            const hour = hourOf(s.time);
            const selected =
              onHourChange != null && hour != null && hour === selectedHour;
            const card = (
            <View
              className={`w-16 items-center gap-1 rounded-md border bg-muted/30 px-1 py-1.5 ${
                selected ? "border-primary" : "border-border"
              }`}
            >
              <Text className="text-[10px] tabular-nums text-muted-foreground">
                {formatHour(s.time)}
              </Text>

              <Stack className="items-center gap-0.5">
                <Row className="items-center gap-0.5">
                  <Waves size={10} color={lightTokens.mutedForeground} />
                  <Text className="text-[8px] font-semibold uppercase tracking-wide text-muted-foreground/60">
                    wv
                  </Text>
                </Row>
                {s.waveHeight != null ? (
                  <Text
                    className="text-[11px] font-medium tabular-nums"
                    style={{
                      color: WAVE_COLOR[waveHeightSeverity(s.waveHeight)],
                    }}
                  >
                    {s.waveHeight.toFixed(1)} m
                  </Text>
                ) : (
                  <Text className="text-[10px] text-muted-foreground">—</Text>
                )}
                {s.waveDirection != null && (
                  <DirectionArrow
                    size={12}
                    color={lightTokens.mutedForeground}
                    degrees={s.waveDirection}
                    testID={`wave-direction-${s.time}`}
                  />
                )}
              </Stack>

              <Stack className="w-full items-center gap-0.5 border-t border-border/50 pt-1">
                <Text
                  className="text-[8px] font-semibold uppercase tracking-wide text-ocean-600/60"
                  style={{ color: palette.ocean600 }}
                >
                  sw
                </Text>
                <Text
                  className="text-[10px] font-medium tabular-nums"
                  style={{ color: palette.ocean600 }}
                >
                  {s.swellWaveHeight != null
                    ? `${s.swellWaveHeight.toFixed(1)} m`
                    : "—"}
                </Text>
                <Text className="text-[10px] tabular-nums text-muted-foreground">
                  {s.swellPeriod != null
                    ? `${s.swellPeriod.toFixed(0)} s`
                    : "—"}
                </Text>
              </Stack>
            </View>
            );
            if (!onHourChange || hour == null) return <View key={s.time}>{card}</View>;
            return (
              <Pressable
                key={s.time}
                onPress={() => onHourChange(hour)}
                accessibilityRole="button"
                accessibilityLabel={`Show ${formatHour(s.time)} on the map`}
                accessibilityState={{ selected }}
              >
                {card}
              </Pressable>
            );
          })}
        </Row>
      </ScrollView>
    </Stack>
  );
}
