import BottomSheet, { BottomSheetView } from "@gorhom/bottom-sheet";
import { type ReactNode, useMemo } from "react";
import { View } from "react-native";

import type { Day } from "@shared/dtos/day";
import { lightTokens } from "@shared/tokens";

import { PointSummaryCard } from "./point-summary-card";
import { hasConditions, WeatherSeaPanel } from "./weather-sea-panel";

// M9b3 WP2: `@gorhom/bottom-sheet` (see the M9b3 plan's library-choice table) — a
// non-modal, persistently-docked panel, unlike the reverted `@expo/ui` prototype.
// M9l WP2 (revised): the day strip used to live in this sheet's handle; it's now
// `DayRail`, a separate bar above the map (matching web's actual layout — see
// day-rail.tsx's own comment). This sheet is purely the weather/sea panel now,
// `expanded` driven by the parent screen (day selection lives there too, since
// tapping an already-selected day in the rail toggles this sheet without the rail
// itself needing to know anything about sheet state).
// M9l WP3: a selected point swaps the body to PointSummaryCard instead — "one
// sheet, one body, swapped by selection state," the plan's own WP3 call, avoiding
// two gorhom instances fighting for the same screen edge (web solves the same
// problem by making Point a fourth tab of the same FeatureDrawer, not a second
// sheet). A point always has *something* to show (Start at minimum), so it can
// expand the sheet even on a day with no weather/sea data — canExpand is `true`
// whenever a point is selected, not just when the day has conditions.
const COLLAPSED_SNAP_PERCENT = 13;
const COLLAPSED_SNAP_POINT = `${COLLAPSED_SNAP_PERCENT}%`;

// How tall the sheet is when collapsed, for a map `containerHeight` tall (gorhom reads a
// percentage snap point against its container). The map's own controls (zoom, edit) sit this
// far above the map's bottom edge so the docked sheet never covers them; an expanded sheet
// may, which is fine, it is the paddler's choice.
export function collapsedSheetHeight(containerHeight: number): number {
  return (containerHeight * COLLAPSED_SNAP_PERCENT) / 100;
}
// M9l WP4 grew the expanded body substantially (two full hourly grids plus the
// tide row, where there used to be one representative-hour line) — 45% capped
// it well before that content fit, found in manual on-device testing. 80% gives
// real room without going edge-to-edge (the map stays partly visible above the
// sheet, matching this sheet's whole "docked over the map" design).
const EXPANDED_SNAP_POINT = "80%";
// Edit mode opens half way (M46), so the map stays in view above the day's points.
const EDITING_SNAP_POINT = "50%";

export function ItinerarySheet({
  selectedDay,
  selectedPointId,
  days,
  avgSpeedKnots,
  onClosePoint,
  onEditPoint,
  onDeletePoint,
  onViewPoint,
  expanded,
  onExpandedChange,
  onRefreshWeather,
  selectedHour,
  onHourChange,
  panGestureDisabled,
  editPanel,
}: {
  selectedDay: Day | null;
  selectedPointId: string | null;
  days: Day[];
  avgSpeedKnots: number;
  onClosePoint: () => void;
  // Set only for the trip leader (M9d/M34): route editing is leader-only.
  onEditPoint?: (pointId: string) => void;
  onDeletePoint?: (pointId: string) => void;
  // Unlike onEditPoint/onDeletePoint, available to every role.
  onViewPoint: (pointId: string) => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  onRefreshWeather?: () => Promise<void>;
  // M35 WP3: the hour the map's velocity overlay shows, picked from the hourly grids.
  selectedHour?: number | null;
  onHourChange?: (hour: number) => void;
  // M34 WP6 fix: while the itinerary screen has a marker drag in flight, this
  // sheet's own content/handle pan gestures must not compete with it for the
  // same touch stream (gorhom's gesture-handler and MapLibre's native drag
  // recognizer were both live over the map at once, otherwise).
  panGestureDisabled?: boolean;
  // Given in edit mode (M46): the day's and the trip's actions, in place of the forecast.
  editPanel?: ReactNode;
}) {
  const showingPoint = selectedPointId != null;
  const editing = editPanel != null;
  const canExpand = editing || showingPoint || hasConditions(selectedDay);
  // A day with no weather/sea data (and no point selected) has nothing to show
  // expanded — leaving the sheet open would strand the user looking at an empty
  // panel over the map.
  const actuallyExpanded = expanded && canExpand;

  const snapPoints = useMemo(
    () =>
      editing
        ? [COLLAPSED_SNAP_POINT, EDITING_SNAP_POINT, EXPANDED_SNAP_POINT]
        : canExpand
          ? [COLLAPSED_SNAP_POINT, EXPANDED_SNAP_POINT]
          : [COLLAPSED_SNAP_POINT],
    [canExpand, editing],
  );

  return (
    <BottomSheet
      // A new sheet for each mode: the two have different stops, and edit mode's must not
      // gain one from the content's height (dynamic sizing).
      key={editing ? "edit" : "view"}
      enableDynamicSizing={editing ? false : undefined}
      index={actuallyExpanded ? 1 : 0}
      snapPoints={snapPoints}
      onChange={(i) => onExpandedChange(i > 0)}
      enableContentPanningGesture={canExpand && !panGestureDisabled}
      enableHandlePanningGesture={canExpand && !panGestureDisabled}
      backgroundStyle={{ backgroundColor: lightTokens.card }}
      handleIndicatorStyle={{ backgroundColor: lightTokens.border }}
      handleComponent={() => (
        <View className="items-center border-b border-border bg-card px-4 pb-2 pt-2">
          <View className="h-1 w-9 rounded-full bg-border" />
        </View>
      )}
    >
      {editing && !showingPoint ? (
        // The panel brings its own scroll view, to keep the days' headers afloat in it.
        editPanel
      ) : (
        <BottomSheetView style={{ paddingBottom: 24 }}>
          {selectedPointId ? (
            <PointSummaryCard
              pointId={selectedPointId}
              days={days}
              avgSpeedKnots={avgSpeedKnots}
              onClose={onClosePoint}
              onEdit={onEditPoint ? () => onEditPoint(selectedPointId) : undefined}
              onDelete={onDeletePoint ? () => onDeletePoint(selectedPointId) : undefined}
              onViewPoint={() => onViewPoint(selectedPointId)}
            />
          ) : (
            <WeatherSeaPanel
              day={selectedDay}
              onRefresh={onRefreshWeather}
              selectedHour={selectedHour}
              onHourChange={onHourChange}
            />
          )}
        </BottomSheetView>
      )}
    </BottomSheet>
  );
}
