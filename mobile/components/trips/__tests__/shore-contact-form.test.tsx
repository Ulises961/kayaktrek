import { fireEvent, render, screen } from "@testing-library/react-native"

import { ShoreContactForm } from "../shore-contact-form"

const contact = {
  shoreContactName: "Ana Ruiz",
  shoreContactPhone: "+34 600 000 000",
  shoreContactEmail: "ana@example.com",
  shoreContactRelationship: "Sister",
}

async function renderForm(props: Partial<React.ComponentProps<typeof ShoreContactForm>> = {}) {
  const onSubmit = jest.fn()
  const onCancel = jest.fn()
  await render(
    <ShoreContactForm initial={contact} submitting={false} error={null} onSubmit={onSubmit} onCancel={onCancel} {...props} />,
  )
  return { onSubmit, onCancel }
}

describe("ShoreContactForm", () => {
  it("starts from the contact on file", async () => {
    await renderForm()

    expect(screen.getByDisplayValue("Ana Ruiz")).toBeTruthy()
    expect(screen.getByDisplayValue("+34 600 000 000")).toBeTruthy()
    expect(screen.getByDisplayValue("ana@example.com")).toBeTruthy()
    expect(screen.getByDisplayValue("Sister")).toBeTruthy()
  })

  it("starts empty when there is no contact yet", async () => {
    await renderForm({ initial: null })

    expect(screen.getByPlaceholderText("Name")).toBeTruthy()
    expect(screen.queryByDisplayValue("Ana Ruiz")).toBeNull()
  })

  it("sends the four fields, trimmed", async () => {
    const { onSubmit } = await renderForm()

    await fireEvent.changeText(screen.getByDisplayValue("Ana Ruiz"), "  Ana R.  ")
    await fireEvent.press(screen.getByTestId("shore-contact-submit"))

    expect(onSubmit).toHaveBeenCalledWith({
      shoreContactName: "Ana R.",
      shoreContactPhone: "+34 600 000 000",
      shoreContactEmail: "ana@example.com",
      shoreContactRelationship: "Sister",
    })
  })

  it("sends what is typed into each field when there was no contact", async () => {
    const { onSubmit } = await renderForm({ initial: null })

    await fireEvent.changeText(screen.getByPlaceholderText("Name"), "Jo Shore")
    await fireEvent.changeText(screen.getByPlaceholderText("Phone"), "555 0100")
    await fireEvent.changeText(screen.getByPlaceholderText("Email"), "jo@example.com")
    await fireEvent.changeText(screen.getByPlaceholderText("Partner, family, friend…"), "Friend")
    await fireEvent.press(screen.getByTestId("shore-contact-submit"))

    expect(onSubmit).toHaveBeenCalledWith({
      shoreContactName: "Jo Shore",
      shoreContactPhone: "555 0100",
      shoreContactEmail: "jo@example.com",
      shoreContactRelationship: "Friend",
    })
  })

  it("sends an emptied field as empty so the contact's detail can be removed", async () => {
    const { onSubmit } = await renderForm()

    await fireEvent.changeText(screen.getByDisplayValue("Sister"), "")
    await fireEvent.press(screen.getByTestId("shore-contact-submit"))

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ shoreContactRelationship: "" }))
  })

  it("shows the reason a save failed", async () => {
    await renderForm({ error: "Enter a valid email address." })

    expect(screen.getByTestId("shore-contact-error").props.children).toBe("Enter a valid email address.")
  })

  it("calls onCancel", async () => {
    const { onCancel } = await renderForm()

    await fireEvent.press(screen.getByTestId("shore-contact-cancel"))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it("cannot be sent or cancelled twice while a save is under way", async () => {
    const { onSubmit, onCancel } = await renderForm({ submitting: true })

    await fireEvent.press(screen.getByTestId("shore-contact-submit"))
    await fireEvent.press(screen.getByTestId("shore-contact-cancel"))

    expect(onSubmit).not.toHaveBeenCalled()
    expect(onCancel).not.toHaveBeenCalled()
  })
})
