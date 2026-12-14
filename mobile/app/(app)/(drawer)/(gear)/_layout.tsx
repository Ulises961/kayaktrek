import { Stack } from "expo-router"

import { stackScreenOptions } from "@mobile/lib/navigation-theme"

// The closet is the stack's first screen, not `new` — see (logs)/_layout.tsx for what
// happens without this. __tests__/routes.test.ts guards every drawer group for it.
export const unstable_settings = {
  initialRouteName: "gear/index",
}

// No Stack.Screen children — see (trips)/_layout.tsx's comment for why. The
// shared screenOptions carry the header's appearance only; each screen still
// sets its own title in-file.
export default function GearStackLayout() {
  return <Stack screenOptions={stackScreenOptions} />
}
