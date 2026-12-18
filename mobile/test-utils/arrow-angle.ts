import { screen } from "@testing-library/react-native"
import type { ReactTestRendererJSON } from "react-test-renderer"

const find = (
  node: ReactTestRendererJSON | ReactTestRendererJSON[] | string | null,
  matches: (node: ReactTestRendererJSON) => boolean,
): ReactTestRendererJSON | null => {
  if (node === null || typeof node === "string") return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = find(child, matches)
      if (found) return found
    }
    return null
  }
  if (matches(node)) return node
  return find(node.children as ReactTestRendererJSON[] | null, matches)
}

/**
 * How far, in degrees clockwise, the drawing inside the `DirectionArrow` with this testID is turned.
 * The turn is the matrix react-native-svg gives the arrow's group.
 */
export function arrowAngle(testID: string): number {
  const arrow = find(screen.toJSON(), (node) => node.props.testID === testID)
  if (!arrow) throw new Error(`No arrow with testID '${testID}'`)
  const turned = find(arrow.children as ReactTestRendererJSON[] | null, (node) => Array.isArray(node.props.matrix))
  if (!turned) throw new Error(`The arrow '${testID}' is not turned inside its drawing`)
  const [cos, sin] = turned.props.matrix as number[]
  return (((Math.atan2(sin, cos) * 180) / Math.PI) + 360) % 360
}
