import { ScrollView } from "react-native"

import { Chip } from "@mobile/components/ui/chip"
import { cn } from "@mobile/lib/cn"

// The category rail over a gear or requirement list: a horizontal row of multi-select chips,
// mirroring Explore's, visible at rest rather than hidden behind a filter sheet. It belongs
// outside the list it filters, so that it stays in reach however far down that is scrolled.
export function CategoryFilter({
  options,
  active,
  onToggle,
  onClear,
  className,
}: {
  /** The categories in use. A chip that filters down to an empty list is a dead control. */
  options: { key: string; label: string }[]
  active: string[]
  onToggle: (key: string) => void
  onClear: () => void
  className?: string
}) {
  // Nothing to choose between. A filter still set keeps the rail, or "All" would be gone
  // along with the only way to clear it.
  if (options.length < 2 && active.length === 0) return null
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2 px-4"
      // The margin holds the chips off the list's edge, where scrolled cards are cut off.
      // `shrink-0` because a ScrollView shrinks by default: a long list below squeezed the
      // rail and cut the bottom off the chips.
      className={cn("mb-2 max-h-11 shrink-0 grow-0", className)}
    >
      <Chip active={active.length === 0} onPress={onClear} testID="filter-all">
        All
      </Chip>
      {options.map((option) => (
        <Chip
          key={option.key}
          active={active.includes(option.key)}
          onPress={() => onToggle(option.key)}
          testID={`filter-${option.key || "uncategorised"}`}
        >
          {option.label}
        </Chip>
      ))}
    </ScrollView>
  )
}
