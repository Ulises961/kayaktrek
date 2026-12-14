import { HeaderHeightContext } from "expo-router/react-navigation"
import { useContext, type ReactNode } from "react"
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { Button } from "./button"
import { Card } from "./card"
import { Screen } from "./layout"
import { Text } from "./text"

// The frame of every create or edit form (M45): the fields scroll, and the submit is pinned
// full-width at the foot, above the keyboard while it is open. The header's back is the way
// out, so there is no Cancel button. The one exception is M43's EditableCard, which edits a
// record in place on its card.
//
// `keyboardVerticalOffset` is the header's height. KeyboardAvoidingView measures its own frame
// from the top of its parent, below the header, so without it the padding comes out short by
// exactly the header and the submit stays half under the keyboard. On an Android build whose
// window resizes for the keyboard the overlap is zero and the view adds nothing.
// `keyboardShouldPersistTaps` lets the first tap on a chip or a picker inside the fields land
// instead of only closing the keyboard.
//
// The fields sit on one card, as a record's detail does (card by role); `before` is for what
// speaks for the whole screen, such as an offline notice, and sits above the card.
export function FormScreen({
  before,
  children,
  submitLabel,
  submittingLabel,
  submitting = false,
  submitDisabled = false,
  onSubmit,
  error,
  submitTestID,
}: {
  before?: ReactNode
  children: ReactNode
  submitLabel: string
  submittingLabel?: string
  submitting?: boolean
  submitDisabled?: boolean
  onSubmit: () => void
  error?: string | null
  submitTestID?: string
}) {
  const headerHeight = useContext(HeaderHeightContext) ?? 0
  const insets = useSafeAreaInsets()
  return (
    <Screen edges={[]}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={headerHeight}
        style={styles.fill}
      >
        <ScrollView
          testID="form-scroll"
          contentContainerClassName="gap-4 p-4"
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {before}
          <Card className="gap-4" testID="form-card">
            {children}
          </Card>
        </ScrollView>
        <View
          className="gap-2 border-t border-border bg-background px-4 pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {error ? (
            <Text className="text-sm text-destructive" testID="form-error">
              {error}
            </Text>
          ) : null}
          <Button
            disabled={submitting || submitDisabled}
            onPress={onSubmit}
            testID={submitTestID}
          >
            {submitting && submittingLabel ? submittingLabel : submitLabel}
          </Button>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  )
}

const styles = StyleSheet.create({ fill: { flex: 1 } })
