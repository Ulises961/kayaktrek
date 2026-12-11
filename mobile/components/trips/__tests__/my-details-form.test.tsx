import { fireEvent, render, screen } from "@testing-library/react-native"

import { EditableCard } from "../../ui/editable-card"
import { Text } from "../../ui/text"
import { MyDetailsFields } from "../my-details-form"

const member = {
  vesselMake: "Valley",
  vesselModel: "Etain",
  vesselLengthCm: 530,
  vesselColorPrimary: "Red",
  vesselColorSecondary: null,
  emergencyContactName: "Jane",
  emergencyContactPhone: "+34600",
  emergencyContactRelationship: null,
}

// The fields as the Float plan tab shows them: inside the card whose Save sends them.
async function renderFields(initial = member) {
  const onSave = jest.fn().mockResolvedValue(undefined)
  await render(
    <EditableCard
      testID="mine"
      title="Ana"
      editLabel="Edit my details"
      canEdit
      form={<MyDetailsFields initial={initial} onSave={onSave} />}
    >
      <Text>Read</Text>
    </EditableCard>,
  )
  await fireEvent.press(screen.getByTestId("mine-edit"))
  return { onSave }
}

describe("MyDetailsFields", () => {
  it("starts from the paddler's current details, a missing one empty", async () => {
    await renderFields()

    expect(screen.getByDisplayValue("Valley")).toBeTruthy()
    expect(screen.getByDisplayValue("530")).toBeTruthy()
    expect(screen.getByDisplayValue("Jane")).toBeTruthy()
    expect(screen.getByTestId("details-vesselColorSecondary").props.value).toBe("")
  })

  it("sends every field, a changed one trimmed and the length as a number", async () => {
    const { onSave } = await renderFields()

    await fireEvent.changeText(screen.getByTestId("details-vesselMake"), "  Prijon ")
    await fireEvent.changeText(screen.getByTestId("details-vesselLengthCm"), "540")
    await fireEvent.press(screen.getByTestId("mine-save"))

    expect(onSave).toHaveBeenCalledWith({
      vesselMake: "Prijon",
      vesselModel: "Etain",
      vesselLengthCm: 540,
      vesselColorPrimary: "Red",
      vesselColorSecondary: null,
      emergencyContactName: "Jane",
      emergencyContactPhone: "+34600",
      emergencyContactRelationship: null,
    })
  })

  it("sends an emptied field as null so the detail is removed", async () => {
    const { onSave } = await renderFields()

    await fireEvent.changeText(screen.getByTestId("details-emergencyContactPhone"), "")
    await fireEvent.changeText(screen.getByTestId("details-vesselLengthCm"), "")
    await fireEvent.press(screen.getByTestId("mine-save"))

    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ emergencyContactPhone: null, vesselLengthCm: null }),
    )
  })

  it("refuses a length that isn't a whole number of centimetres, and says so on the card", async () => {
    const { onSave } = await renderFields()

    await fireEvent.changeText(screen.getByTestId("details-vesselLengthCm"), "five metres")
    await fireEvent.press(screen.getByTestId("mine-save"))

    expect(await screen.findByText("Length is in whole centimetres.")).toBeTruthy()
    expect(onSave).not.toHaveBeenCalled()
  })
})
