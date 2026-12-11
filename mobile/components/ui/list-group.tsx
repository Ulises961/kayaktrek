import * as React from "react"
import { Pressable, StyleSheet, View } from "react-native"

import { lightTokens } from "@shared/tokens"

import { cn } from "../../lib/cn"
import { Card } from "./card"

// A group of small records (gear in a category, requirements, crew, documents) on one card,
// the rows separated by a hairline (M45). The mobile port of web's ListRow
// (frontend/components/common/list-row.tsx): a card per record put a border and a shadow
// around every line of a list. Something you tap to open (a trip, a log) stays its own card.
//
// The separators are drawn here, between the rendered rows, rather than as a border on each
// row: React Native has no `last:` to drop the final one, and a row behind a condition
// renders `false`, which must not leave a gap with a line under it.
export function ListGroup({
  children,
  className,
  testID,
}: {
  children: React.ReactNode
  className?: string
  testID?: string
}) {
  const rows = React.Children.toArray(children).filter(React.isValidElement)
  return (
    <Card className={cn("p-0", className)} testID={testID}>
      {rows.map((row, index) => (
        <React.Fragment key={row.key ?? index}>
          {index > 0 && <View testID="list-group-separator" style={styles.separator} />}
          {row}
        </React.Fragment>
      ))}
    </Card>
  )
}

// One record in a ListGroup. Pressable when it opens or toggles something.
export function ListGroupRow({
  children,
  className,
  onPress,
  disabled,
  testID,
}: {
  children: React.ReactNode
  className?: string
  onPress?: () => void
  disabled?: boolean
  testID?: string
}) {
  const rowClass = cn("gap-2 px-4 py-3", className)
  if (!onPress) {
    return (
      <View className={rowClass} testID={testID}>
        {children}
      </View>
    )
  }
  return (
    <Pressable
      className={cn(rowClass, "active:bg-muted")}
      onPress={onPress}
      disabled={disabled}
      testID={testID}
    >
      {children}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: lightTokens.border,
    marginHorizontal: 16,
  },
})
