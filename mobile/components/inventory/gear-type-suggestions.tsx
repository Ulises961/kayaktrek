import type { GearType } from "@shared/dtos/gear-type"

import { Chip } from "@mobile/components/ui/chip"

/** The few types a name most likely means, as chips to pick from. */
export function GearTypeSuggestions({
  suggestions,
  disabled,
  onPick,
}: {
  suggestions: GearType[]
  disabled?: boolean
  onPick: (gearType: GearType) => void
}) {
  return suggestions.map((gearType) => (
    <Chip key={gearType.slug} disabled={disabled} onPress={() => onPick(gearType)}>
      {gearType.name}
    </Chip>
  ))
}
