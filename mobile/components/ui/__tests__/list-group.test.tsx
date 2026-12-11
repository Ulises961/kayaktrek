import { fireEvent, render } from "@testing-library/react-native"
import { StyleSheet } from "react-native"

import { lightTokens } from "@shared/tokens"

import { ListGroup, ListGroupRow } from "../list-group"
import { Text } from "../text"

// A group of small records (M45): one card, the rows inside separated by a hairline, the
// mobile port of web's ListRow. A card per row is what this replaces.
describe("ListGroup", () => {
  it("separates its rows with a hairline between each pair, none at the edges", async () => {
    const { getAllByTestId, getByText } = await render(
      <ListGroup>
        <ListGroupRow>
          <Text>Paddle</Text>
        </ListGroupRow>
        <ListGroupRow>
          <Text>Spray deck</Text>
        </ListGroupRow>
        <ListGroupRow>
          <Text>Pump</Text>
        </ListGroupRow>
      </ListGroup>,
    )

    expect(getByText("Paddle")).toBeTruthy()
    expect(getByText("Pump")).toBeTruthy()
    expect(getAllByTestId("list-group-separator")).toHaveLength(2)
  })

  it("draws the separator in the shared border colour", async () => {
    const { getByTestId } = await render(
      <ListGroup>
        <ListGroupRow>
          <Text>Paddle</Text>
        </ListGroupRow>
        <ListGroupRow>
          <Text>Pump</Text>
        </ListGroupRow>
      </ListGroup>,
    )

    const style = StyleSheet.flatten(getByTestId("list-group-separator").props.style)
    expect(style.backgroundColor).toBe(lightTokens.border)
  })

  it("does not leave a stray separator for a row that is not rendered", async () => {
    // A row behind a condition (`{canEdit && <ListGroupRow>}`) is `false`, not a row.
    const showSecond = false
    const { queryAllByTestId } = await render(
      <ListGroup>
        <ListGroupRow>
          <Text>Paddle</Text>
        </ListGroupRow>
        {showSecond && (
          <ListGroupRow>
            <Text>Pump</Text>
          </ListGroupRow>
        )}
      </ListGroup>,
    )

    expect(queryAllByTestId("list-group-separator")).toHaveLength(0)
  })
})

describe("ListGroupRow", () => {
  it("runs its action when the row is pressable", async () => {
    const onPress = jest.fn()
    const { getByTestId } = await render(
      <ListGroup>
        <ListGroupRow onPress={onPress} testID="row">
          <Text>Paddle</Text>
        </ListGroupRow>
      </ListGroup>,
    )

    await fireEvent.press(getByTestId("row"))
    expect(onPress).toHaveBeenCalledTimes(1)
  })
})
