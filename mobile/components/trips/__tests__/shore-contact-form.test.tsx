import { fireEvent, render, screen } from "@testing-library/react-native"

import { EditableCard } from "../../ui/editable-card"
import { Text } from "../../ui/text"
import { ShoreContactFields } from "../shore-contact-form"

const contact = {
  shoreContactName: "Ana Ruiz",
  shoreContactPhone: "+34 600 000 000",
  shoreContactEmail: "ana@example.com",
  shoreContactRelationship: "Sister",
}

// The fields as the Float plan tab shows them: inside the card whose Save sends them.
async function renderFields(initial: typeof contact | null = contact) {
  const onSave = jest.fn().mockResolvedValue(undefined)
  await render(
    <EditableCard
      testID="shore-contact"
      title="Shore contact"
      editLabel="Edit shore contact"
      canEdit
      form={<ShoreContactFields initial={initial} onSave={onSave} />}
    >
      <Text>Read</Text>
    </EditableCard>,
  )
  await fireEvent.press(screen.getByTestId("shore-contact-edit"))
  return { onSave }
}

describe("ShoreContactFields", () => {
  it("starts from the contact on file", async () => {
    await renderFields()

    expect(screen.getByDisplayValue("Ana Ruiz")).toBeTruthy()
    expect(screen.getByDisplayValue("+34 600 000 000")).toBeTruthy()
    expect(screen.getByDisplayValue("ana@example.com")).toBeTruthy()
    expect(screen.getByDisplayValue("Sister")).toBeTruthy()
  })

  it("starts empty when there is no contact yet", async () => {
    await renderFields(null)

    expect(screen.getByPlaceholderText("Name")).toBeTruthy()
    expect(screen.queryByDisplayValue("Ana Ruiz")).toBeNull()
  })

  it("sends the four fields, trimmed", async () => {
    const { onSave } = await renderFields()

    await fireEvent.changeText(screen.getByDisplayValue("Ana Ruiz"), "  Ana R.  ")
    await fireEvent.press(screen.getByTestId("shore-contact-save"))

    expect(onSave).toHaveBeenCalledWith({
      shoreContactName: "Ana R.",
      shoreContactPhone: "+34 600 000 000",
      shoreContactEmail: "ana@example.com",
      shoreContactRelationship: "Sister",
    })
  })

  it("sends what is typed into each field when there was no contact", async () => {
    const { onSave } = await renderFields(null)

    await fireEvent.changeText(screen.getByPlaceholderText("Name"), "Jo Shore")
    await fireEvent.changeText(screen.getByPlaceholderText("Phone"), "555 0100")
    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "jo@example.com")
    await fireEvent.changeText(screen.getByPlaceholderText("Partner, family, friend…"), "Friend")
    await fireEvent.press(screen.getByTestId("shore-contact-save"))

    expect(onSave).toHaveBeenCalledWith({
      shoreContactName: "Jo Shore",
      shoreContactPhone: "555 0100",
      shoreContactEmail: "jo@example.com",
      shoreContactRelationship: "Friend",
    })
  })

  it("sends an emptied field as empty so the contact's detail can be removed", async () => {
    const { onSave } = await renderFields()

    await fireEvent.changeText(screen.getByDisplayValue("Sister"), "")
    await fireEvent.press(screen.getByTestId("shore-contact-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ shoreContactRelationship: "" }))
  })
})
