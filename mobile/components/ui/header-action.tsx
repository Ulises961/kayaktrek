import { Link, type Href } from "expo-router"
import { PlusIcon } from "lucide-react-native"

import { lightTokens } from "@shared/tokens"

import { Button } from "./button"

// A list screen's create button, rendered from its header's `headerRight` (M45). Web puts a
// small CTA to the right of every list page's title; on a phone the title is in the native
// header, so the button sits there too. One place and one look on every list screen.
//
// `href` for a create flow that is its own route, `onPress` for anything else.
export function HeaderAction({
  label,
  href,
  onPress,
  disabled,
  testID,
}: {
  label: string
  href?: Href
  onPress?: () => void
  disabled?: boolean
  testID?: string
}) {
  const button = (
    <Button
      size="sm"
      variant="cta"
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      icon={<PlusIcon size={14} color={lightTokens.ctaForeground} />}
    >
      {label}
    </Button>
  )
  if (!href || disabled) return button
  return (
    <Link href={href} asChild>
      {button}
    </Link>
  )
}
