import { CheckIcon, PencilIcon } from "lucide-react-native"
import { Pressable, View } from "react-native"

import { palette } from "@shared/tokens"

import { cn } from "../../lib/cn"
import { Text } from "../ui/text"

// The itinerary's switch between view mode and edit mode (M42), on the map since M43. It
// changes what the map does, so it sits with the map's other controls instead of in the trip's
// header, which only reports status. A labelled pill rather than a bare pencil: a mode switch
// has to say which mode is on. Whether to render it at all is the caller's call
// (`canEditRoute`); this only says which way the next press goes.
//
// Card styling as `ZoomControl`, in the opposite corner, lifted by `bottomInset` so the docked
// itinerary sheet never covers it while collapsed.
export function MapEditControl({
  editing,
  onToggle,
  bottomInset,
}: {
  editing: boolean
  onToggle: () => void
  bottomInset: number
}) {
  const Icon = editing ? CheckIcon : PencilIcon
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={editing ? "Finish editing the route" : "Edit the route"}
      accessibilityState={{ selected: editing }}
      testID="edit-mode-toggle"
      className={cn(
        "absolute right-4 h-11 flex-row items-center gap-1.5 rounded-full border px-4",
        editing ? "border-primary bg-primary" : "border-border bg-card",
      )}
      style={{ bottom: bottomInset, elevation: 2, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 3 }}
    >
      <Icon size={16} color={editing ? palette.sand : palette.ocean700} />
      <View>
        <Text className={cn("text-sm font-medium", editing && "text-primary-foreground")}>
          {editing ? "Done" : "Edit"}
        </Text>
      </View>
    </Pressable>
  )
}
