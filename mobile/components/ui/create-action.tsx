import { Link, type Href } from "expo-router"
import { PlusIcon } from "lucide-react-native"

import { lightTokens } from "@shared/tokens"

import { Button } from "./button"
import { Row } from "./layout"

// A list screen's create button (M45), on its own row at the top of the page: under the
// header, above the content, right-aligned, as web's sits right of the page title. It stays
// put while the list scrolls under it. In the native header it read as navigation chrome,
// detached from the page it creates into.
//
// `href` for a create flow that is its own route, `onPress` for anything else.
export function CreateAction({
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
  return (
    <Row className="justify-end px-4 pt-3">
      {href && !disabled ? (
        <Link href={href} asChild>
          {button}
        </Link>
      ) : (
        button
      )}
    </Row>
  )
}
