import { act, fireEvent, render, waitFor, within } from "@testing-library/react-native"
import { useState } from "react"
import { Alert } from "react-native"
import { z } from "zod"

import { EditableCard, useEditableSave } from "../editable-card"
import { Input } from "../input"
import { Text } from "../text"

// A form as a tab writes one: it owns its fields and hands the card what saving means.
function NameForm({ onSave }: { onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState("Cap de Creus")
  useEditableSave(() => onSave(name))
  return <Input value={name} onChangeText={setName} testID="name-field" />
}

async function renderCard({
  canEdit = true,
  onSave = jest.fn().mockResolvedValue(undefined),
  onDelete,
  editBlockedNote,
}: {
  canEdit?: boolean
  onSave?: (name: string) => Promise<void>
  onDelete?: () => Promise<void>
  editBlockedNote?: string
} = {}) {
  const tree = await render(
    <EditableCard
      testID="spot"
      title="Spot"
      editLabel="Edit spot"
      canEdit={canEdit}
      editBlockedNote={editBlockedNote}
      form={<NameForm onSave={onSave} />}
      onDelete={onDelete}
      deleteConfirmation={{ title: "Delete spot?", message: "It goes for everyone." }}
    >
      <Text>Cap de Creus, seen</Text>
    </EditableCard>,
  )
  return { ...tree, onSave }
}

// The buttons of the confirmation Alert the card raised, by what they say.
function answerOf(alertSpy: jest.SpyInstance, text: string) {
  const buttons = alertSpy.mock.calls[0][2] as { text: string; style?: string; onPress?: () => void }[]
  return buttons.find((button) => button.text === text)
}

beforeEach(() => {
  jest.restoreAllMocks()
})

describe("EditableCard — reading", () => {
  it("is read-only: the title and what it holds, with one pencil for someone who may edit", async () => {
    const { getByText, getByTestId, getByLabelText, queryByTestId } = await renderCard()

    expect(getByText("Spot")).toBeTruthy()
    expect(getByText("Cap de Creus, seen")).toBeTruthy()
    expect(getByLabelText("Edit spot")).toBe(getByTestId("spot-edit"))
    expect(queryByTestId("spot-save")).toBeNull()
    expect(queryByTestId("name-field")).toBeNull()
  })

  it("shows no pencil to someone who may not edit", async () => {
    const { queryByTestId, getByText } = await renderCard({ canEdit: false })

    expect(queryByTestId("spot-edit")).toBeNull()
    expect(getByText("Cap de Creus, seen")).toBeTruthy()
  })

  it("says why instead of offering a form that cannot save", async () => {
    const { queryByTestId, getByText } = await renderCard({
      editBlockedNote: "Editing the spot needs a connection.",
    })

    expect(queryByTestId("spot-edit")).toBeNull()
    expect(getByText("Editing the spot needs a connection.")).toBeTruthy()
  })

  it("keeps the reason to itself when nobody could edit anyway", async () => {
    const { queryByText } = await renderCard({
      canEdit: false,
      editBlockedNote: "Editing the spot needs a connection.",
    })

    expect(queryByText("Editing the spot needs a connection.")).toBeNull()
  })
})

describe("EditableCard — editing", () => {
  it("turns into its form in place, with Save and Cancel at its foot and the pencil gone", async () => {
    const { getByTestId, queryByTestId, queryByText } = await renderCard()

    await fireEvent.press(getByTestId("spot-edit"))

    expect(getByTestId("name-field").props.value).toBe("Cap de Creus")
    const actions = within(getByTestId("spot-actions"))
    expect(actions.getByTestId("spot-save")).toBeTruthy()
    expect(actions.getByTestId("spot-cancel")).toBeTruthy()
    expect(queryByTestId("spot-edit")).toBeNull()
    expect(queryByText("Cap de Creus, seen")).toBeNull()
  })

  it("saves what the form holds, then goes back to reading", async () => {
    const { getByTestId, queryByTestId, onSave } = await renderCard()
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.changeText(getByTestId("name-field"), "Cala Montjoi")
    await fireEvent.press(getByTestId("spot-save"))

    await waitFor(() => expect(queryByTestId("spot-save")).toBeNull())
    expect(onSave).toHaveBeenCalledWith("Cala Montjoi")
    expect(getByTestId("spot-edit")).toBeTruthy()
  })

  it("holds the controls while the save is under way, so it cannot be sent twice", async () => {
    let finish: () => void = () => {}
    const onSave = jest.fn(() => new Promise<void>((resolve) => (finish = resolve)))
    const { getByTestId } = await renderCard({ onSave })
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.press(getByTestId("spot-save"))

    expect(getByTestId("spot-save").props.accessibilityState?.disabled).toBe(true)
    expect(getByTestId("spot-cancel").props.accessibilityState?.disabled).toBe(true)
    await fireEvent.press(getByTestId("spot-save"))
    expect(onSave).toHaveBeenCalledTimes(1)
    await act(async () => finish())
  })

  it("stays in the form and says why when the save is refused", async () => {
    const onSave = jest.fn().mockRejectedValue(new Error("Only the leader can change this."))
    const { getByTestId, findByTestId } = await renderCard({ onSave })
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.press(getByTestId("spot-save"))

    expect((await findByTestId("spot-error")).props.children).toBe("Only the leader can change this.")
    expect(getByTestId("name-field").props.value).toBe("Cap de Creus")
    expect(getByTestId("spot-save").props.accessibilityState?.disabled).toBeFalsy()
  })

  it("shows the schema's own message when the form is refused before it is sent", async () => {
    const onSave = jest.fn().mockImplementation(async () => {
      z.object({ end: z.string().min(1, "Choose the end date.") }).parse({ end: "" })
    })
    const { getByTestId, findByTestId } = await renderCard({ onSave })
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.press(getByTestId("spot-save"))

    expect((await findByTestId("spot-error")).props.children).toBe("Choose the end date.")
  })

  it("gives a plain message when the failure carries none", async () => {
    const onSave = jest.fn().mockRejectedValue("boom")
    const { getByTestId, findByTestId } = await renderCard({ onSave })
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.press(getByTestId("spot-save"))

    expect((await findByTestId("spot-error")).props.children).toBe("Couldn't save the changes.")
  })

  it("leaves things as they were on Cancel, and opens fresh the next time", async () => {
    const { getByTestId, queryByTestId, getByText, onSave } = await renderCard()
    await fireEvent.press(getByTestId("spot-edit"))
    await fireEvent.changeText(getByTestId("name-field"), "Elsewhere")

    await fireEvent.press(getByTestId("spot-cancel"))

    expect(onSave).not.toHaveBeenCalled()
    expect(queryByTestId("spot-save")).toBeNull()
    expect(getByText("Cap de Creus, seen")).toBeTruthy()
    await fireEvent.press(getByTestId("spot-edit"))
    expect(getByTestId("name-field").props.value).toBe("Cap de Creus")
  })

  it("forgets a refusal once the edit is cancelled", async () => {
    const onSave = jest.fn().mockRejectedValue(new Error("Refused."))
    const { getByTestId, findByTestId, queryByTestId } = await renderCard({ onSave })
    await fireEvent.press(getByTestId("spot-edit"))
    await fireEvent.press(getByTestId("spot-save"))
    await findByTestId("spot-error")

    await fireEvent.press(getByTestId("spot-cancel"))
    await fireEvent.press(getByTestId("spot-edit"))

    expect(queryByTestId("spot-error")).toBeNull()
  })
})

describe("EditableCard — accessory", () => {
  it("keeps the badge in view, on its own line below the title, while the card is edited", async () => {
    const { getByText, getByTestId } = await render(
      <EditableCard
        testID="spot"
        title="Spot"
        accessory={<Text>Permit</Text>}
        editLabel="Edit spot"
        canEdit
        form={<NameForm onSave={jest.fn()} />}
      >
        <Text>Cap de Creus, seen</Text>
      </EditableCard>,
    )
    await fireEvent.press(getByTestId("spot-edit"))

    expect(getByText("Permit")).toBeTruthy()
    // Save and Cancel sit at the foot of the form, so the title's corner holds nothing the badge
    // could compete with for room.
    const corner = within(getByTestId("spot-corner"))
    expect(corner.queryByTestId("spot-save")).toBeNull()
    expect(corner.queryByTestId("spot-cancel")).toBeNull()
    expect(corner.queryByText("Permit")).toBeNull()
  })
})

describe("EditableCard — deleting", () => {
  it("keeps Delete inside the form, in the row with Save and Cancel, never on the card being read", async () => {
    const { getByTestId, queryByTestId } = await renderCard({ onDelete: jest.fn().mockResolvedValue(undefined) })

    expect(queryByTestId("spot-delete")).toBeNull()
    await fireEvent.press(getByTestId("spot-edit"))

    expect(within(getByTestId("spot-actions")).getByTestId("spot-delete")).toBeTruthy()
  })

  it("offers no Delete when the usage has nothing to delete", async () => {
    const { getByTestId, queryByTestId } = await renderCard()
    await fireEvent.press(getByTestId("spot-edit"))

    expect(queryByTestId("spot-delete")).toBeNull()
  })

  it("asks first, and deletes only once it is confirmed", async () => {
    const onDelete = jest.fn().mockResolvedValue(undefined)
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const { getByTestId } = await renderCard({ onDelete })
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.press(getByTestId("spot-delete"))

    expect(alertSpy).toHaveBeenCalledWith("Delete spot?", "It goes for everyone.", expect.any(Array))
    expect(onDelete).not.toHaveBeenCalled()
    expect(answerOf(alertSpy, "Delete")?.style).toBe("destructive")
    await act(async () => {
      answerOf(alertSpy, "Delete")?.onPress?.()
    })
    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it("does nothing when the question is answered Cancel", async () => {
    const onDelete = jest.fn().mockResolvedValue(undefined)
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const { getByTestId } = await renderCard({ onDelete })
    await fireEvent.press(getByTestId("spot-edit"))
    await fireEvent.press(getByTestId("spot-delete"))

    await act(async () => {
      answerOf(alertSpy, "Cancel")?.onPress?.()
    })

    expect(onDelete).not.toHaveBeenCalled()
    expect(getByTestId("spot-save")).toBeTruthy()
  })

  it("stays in the form and says why when the delete is refused", async () => {
    const onDelete = jest.fn().mockRejectedValue(new Error("This document can no longer be changed."))
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => {})
    const { getByTestId, findByTestId } = await renderCard({ onDelete })
    await fireEvent.press(getByTestId("spot-edit"))
    await fireEvent.press(getByTestId("spot-delete"))

    await act(async () => {
      answerOf(alertSpy, "Delete")?.onPress?.()
    })

    expect((await findByTestId("spot-error")).props.children).toBe("This document can no longer be changed.")
    expect(getByTestId("spot-save")).toBeTruthy()
  })
})

describe("EditableCard — naming what Save and Delete do", () => {
  it("says what saving and deleting mean when Save and Delete would be too vague", async () => {
    const { getByTestId, getByText } = await render(
      <EditableCard
        testID="spot"
        title="Spot"
        editLabel="Edit spot"
        canEdit
        saveLabel="Record departure"
        deleteLabel="Remove from trip"
        form={<NameForm onSave={jest.fn().mockResolvedValue(undefined)} />}
        onDelete={jest.fn()}
        deleteConfirmation={{ title: "Remove?", message: "Gone." }}
      >
        <Text>Read</Text>
      </EditableCard>,
    )
    await fireEvent.press(getByTestId("spot-edit"))

    expect(within(getByTestId("spot-save")).getByText("Record departure")).toBeTruthy()
    expect(within(getByTestId("spot-delete")).getByText("Remove from trip")).toBeTruthy()
    expect(getByText("Cancel")).toBeTruthy()
  })
})

// A card whose only change is its Delete: there is nothing to save, so no Save is offered.
describe("EditableCard — nothing to save", () => {
  async function renderDeleteOnly(onDelete = jest.fn().mockResolvedValue(undefined)) {
    const tree = await render(
      <EditableCard
        testID="spot"
        title="Spot"
        editLabel="Edit spot"
        canEdit
        onDelete={onDelete}
        deleteConfirmation={{ title: "Delete spot?", message: "It goes for everyone." }}
      >
        <Text>Cap de Creus, seen</Text>
      </EditableCard>,
    )
    return { ...tree, onDelete }
  }

  it("offers Delete and a way out, but no Save", async () => {
    const { getByTestId, queryByTestId } = await renderDeleteOnly()
    await fireEvent.press(getByTestId("spot-edit"))

    const actions = within(getByTestId("spot-actions"))
    expect(actions.getByTestId("spot-delete")).toBeTruthy()
    expect(actions.getByText("Done")).toBeTruthy()
    expect(queryByTestId("spot-save")).toBeNull()
  })

  it("goes back to reading on Done, having changed nothing", async () => {
    const { getByTestId, getByText, onDelete } = await renderDeleteOnly()
    await fireEvent.press(getByTestId("spot-edit"))

    await fireEvent.press(getByTestId("spot-cancel"))

    expect(getByText("Cap de Creus, seen")).toBeTruthy()
    expect(onDelete).not.toHaveBeenCalled()
  })
})

describe("EditableCard — leading", () => {
  it("shows what leads the title, an avatar for example, while read and while edited", async () => {
    const { getByTestId, getByText } = await render(
      <EditableCard
        testID="spot"
        title="Spot"
        leading={<Text>avatar</Text>}
        editLabel="Edit spot"
        canEdit
        form={<NameForm onSave={jest.fn()} />}
      >
        <Text>Read</Text>
      </EditableCard>,
    )

    expect(getByText("avatar")).toBeTruthy()
    await fireEvent.press(getByTestId("spot-edit"))
    expect(getByText("avatar")).toBeTruthy()
  })
})

describe("EditableCard — a form that never said how to save", () => {
  it("fails where it can be seen, instead of closing as though the changes were kept", async () => {
    const { getByTestId, findByTestId } = await render(
      <EditableCard testID="bare" title="Bare" editLabel="Edit bare" canEdit form={<Text>No hook here</Text>}>
        <Text>Read</Text>
      </EditableCard>,
    )
    await fireEvent.press(getByTestId("bare-edit"))

    await fireEvent.press(getByTestId("bare-save"))

    expect((await findByTestId("bare-error")).props.children).toMatch(/useEditableSave/)
    expect(getByTestId("bare-save")).toBeTruthy()
  })
})

describe("useEditableSave", () => {
  it("refuses to run outside an editable card, where there is nobody to save for", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {})

    await expect(render(<NameForm onSave={jest.fn()} />)).rejects.toThrow(/EditableCard/)
  })
})

describe("EditableCard — footer", () => {
  it("shows actions under the content while read, and puts them away while the card is a form", async () => {
    const { getByTestId, getByText, queryByText } = await render(
      <EditableCard testID="spot" title="Spot" editLabel="Edit spot" canEdit form={<NameForm onSave={jest.fn()} />} footer={<Text>Do something</Text>}>
        <Text>Cap de Creus, seen</Text>
      </EditableCard>,
    )
    expect(getByText("Do something")).toBeTruthy()

    await fireEvent.press(getByTestId("spot-edit"))

    expect(queryByText("Do something")).toBeNull()
  })
})
