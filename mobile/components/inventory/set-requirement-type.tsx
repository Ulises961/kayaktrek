import type { GearType } from "@shared/dtos/gear-type"
import { closestGearTypes } from "@shared/inventory/suggest"

import { GearTypePicker } from "@mobile/components/inventory/gear-type-picker"
import { GearTypeSuggestions } from "@mobile/components/inventory/gear-type-suggestions"
import { Row, Stack } from "@mobile/components/ui/layout"
import { Text } from "@mobile/components/ui/text"

// An untyped requirement cannot say which gear fills it, so it is asked first (M44): the closest
// matches to its name, or any other type.
export function SetRequirementType({
  requirementName,
  gearTypes,
  disabled,
  onSet,
}: {
  requirementName: string
  gearTypes: GearType[]
  disabled: boolean
  onSet: (gearType: GearType) => void
}) {
  if (disabled) {
    return <Text className="text-sm text-muted-foreground">Set what it needs when you are back online.</Text>
  }
  return (
    <Stack className="flex-1 gap-1">
      <Text className="text-sm text-muted-foreground">What is needed here?</Text>
      <Row className="flex-wrap items-center gap-2">
        <GearTypeSuggestions suggestions={closestGearTypes(requirementName, gearTypes)} onPick={onSet} />
        <GearTypePicker
          gearTypes={gearTypes}
          value={null}
          onChange={(gearType) => gearType && onSet(gearType)}
          shareableOnly
          inline
          placeholder="Other type"
          label={`Type of ${requirementName}`}
        />
      </Row>
    </Stack>
  )
}
