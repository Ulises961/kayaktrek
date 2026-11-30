import { fireEvent, render, screen } from "@testing-library/react-native"

import { DIALOG_ID, willPick } from "../../../test-utils/mock-date-dialog"
import { DateField } from "../date-field"

const dialog = () => screen.queryByTestId(DIALOG_ID.dialog)
const shown = (id: string) => screen.getByTestId(id).props.children

describe("DateField", () => {
  it("shows the chosen day, or the placeholder when there is none", async () => {
    const { rerender } = await render(<DateField value="2026-12-01" onChange={jest.fn()} placeholder="Pick a date" />)
    expect(screen.getByText("1 Dec 2026")).toBeTruthy()

    await rerender(<DateField value={null} onChange={jest.fn()} placeholder="Pick a date" />)
    expect(screen.getByText("Pick a date")).toBeTruthy()
  })

  it("keeps the dialog shut until the field is tapped", async () => {
    await render(<DateField value="2026-12-01" onChange={jest.fn()} testID="date" />)
    expect(dialog()).toBeNull()

    await fireEvent.press(screen.getByTestId("date"))
    expect(dialog()).toBeTruthy()
  })

  it("opens on the current day and limits the dialog to the bounds it was given", async () => {
    await render(<DateField value="2026-12-01" min="2026-11-28" max="2026-12-10" onChange={jest.fn()} testID="date" />)
    await fireEvent.press(screen.getByTestId("date"))

    expect(shown(DIALOG_ID.value)).toBe("2026-12-01T00:00:00.000Z")
    expect(shown(DIALOG_ID.min)).toBe("2026-11-28T00:00:00.000Z")
    expect(shown(DIALOG_ID.max)).toBe("2026-12-10T00:00:00.000Z")
  })

  it("opens on the earliest allowed day when it has no value yet", async () => {
    await render(<DateField value={null} min="2026-12-02" onChange={jest.fn()} testID="date" />)
    await fireEvent.press(screen.getByTestId("date"))

    expect(shown(DIALOG_ID.value)).toBe("2026-12-02T00:00:00.000Z")
  })

  it("reports the picked day as a plain date and closes the dialog", async () => {
    willPick("2026-12-04")
    const onChange = jest.fn()
    await render(<DateField value="2026-12-01" onChange={onChange} testID="date" />)
    await fireEvent.press(screen.getByTestId("date"))

    await fireEvent.press(screen.getByTestId(DIALOG_ID.pick))

    expect(onChange).toHaveBeenCalledWith("2026-12-04")
    expect(dialog()).toBeNull()
  })

  it("changes nothing when the dialog is dismissed", async () => {
    const onChange = jest.fn()
    await render(<DateField value="2026-12-01" onChange={onChange} testID="date" />)
    await fireEvent.press(screen.getByTestId("date"))

    await fireEvent.press(screen.getByTestId(DIALOG_ID.cancel))

    expect(onChange).not.toHaveBeenCalled()
    expect(dialog()).toBeNull()
  })

  it("does not open while disabled", async () => {
    await render(<DateField value="2026-12-01" onChange={jest.fn()} disabled testID="date" />)
    await fireEvent.press(screen.getByTestId("date"))

    expect(dialog()).toBeNull()
  })
})
