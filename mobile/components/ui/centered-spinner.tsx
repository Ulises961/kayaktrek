import { ActivityIndicator, StyleSheet, View } from "react-native"

// The spinner for a list that has not arrived, on a screen that keeps its own chrome (tabs, a
// search bar) while it waits. It lies over the whole screen so as to sit at its centre, where a
// spinner inside the list would hang under whatever is above it. Touches pass through.
export function CenteredSpinner({ testID }: { testID: string }) {
  return (
    // Not the `inset-0` class, which had no effect on the phone and left the spinner at the top.
    <View className="items-center justify-center" style={StyleSheet.absoluteFill} pointerEvents="none">
      <ActivityIndicator testID={testID} />
    </View>
  )
}
