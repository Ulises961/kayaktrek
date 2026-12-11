import { fireEvent, render, screen } from "@testing-library/react-native"

import type { ShuttleVehicle } from "@shared/dtos/shuttle-vehicle"

import { EditableCard } from "../../ui/editable-card"
import { Text } from "../../ui/text"
import { VehicleAddForm, VehicleEditFields } from "../vehicle-form"

const van: ShuttleVehicle = {
  id: "01998e2a-0000-7000-8000-000000000011",
  vehicleDescription: "Silver van",
  driverName: "Lea",
  seatsAvailable: 4,
  kayakSpots: 2,
  pickupPoint: "Harbour car park",
  passengers: [],
}

// The fields as the card of a saved vehicle shows them: inside the card whose Save sends them.
async function renderEdit(vehicle: ShuttleVehicle = van) {
  const onSave = jest.fn().mockResolvedValue(undefined)
  await render(
    <EditableCard
      testID="van"
      title="Silver van"
      editLabel="Edit van"
      canEdit
      form={<VehicleEditFields vehicle={vehicle} onSave={onSave} />}
    >
      <Text>Read</Text>
    </EditableCard>,
  )
  await fireEvent.press(screen.getByTestId("van-edit"))
  return { onSave }
}

describe("VehicleEditFields", () => {
  it("starts from everything the vehicle holds", async () => {
    await renderEdit()

    expect(screen.getByDisplayValue("Silver van")).toBeTruthy()
    expect(screen.getByDisplayValue("Lea")).toBeTruthy()
    expect(screen.getByDisplayValue("4")).toBeTruthy()
    expect(screen.getByDisplayValue("2")).toBeTruthy()
    expect(screen.getByDisplayValue("Harbour car park")).toBeTruthy()
  })

  it("sends the fields as they stand, the counts as numbers", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.changeText(screen.getByDisplayValue("Lea"), "  Lea D.  ")
    await fireEvent.changeText(screen.getByDisplayValue("4"), "5")
    await fireEvent.press(screen.getByTestId("van-save"))

    expect(onSave).toHaveBeenCalledWith({
      vehicleDescription: "Silver van",
      driverName: "Lea D.",
      seatsAvailable: 5,
      kayakSpots: 2,
      pickupPoint: "Harbour car park",
    })
  })

  it("sends an emptied field as empty, so what was saved can be removed", async () => {
    const { onSave } = await renderEdit()

    await fireEvent.changeText(screen.getByDisplayValue("Harbour car park"), "")
    await fireEvent.changeText(screen.getByDisplayValue("2"), "")
    await fireEvent.press(screen.getByTestId("van-save"))

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ pickupPoint: "", kayakSpots: null }))
  })
})

describe("VehicleAddForm", () => {
  async function renderAdd(props: Partial<React.ComponentProps<typeof VehicleAddForm>> = {}) {
    const onSubmit = jest.fn()
    const onCancel = jest.fn()
    await render(<VehicleAddForm submitting={false} error={null} onSubmit={onSubmit} onCancel={onCancel} {...props} />)
    return { onSubmit, onCancel }
  }

  it("sends what was filled in and leaves the rest out rather than sending empty values", async () => {
    const { onSubmit } = await renderAdd()

    await fireEvent.changeText(screen.getByPlaceholderText("Vehicle (e.g. Silver van)"), " Red car ")
    await fireEvent.changeText(screen.getByPlaceholderText("Seats"), "3")
    await fireEvent.press(screen.getByText("Add vehicle"))

    expect(onSubmit).toHaveBeenCalledWith({
      vehicleDescription: "Red car",
      driverName: undefined,
      seatsAvailable: 3,
      kayakSpots: undefined,
      pickupPoint: undefined,
    })
  })

  it("shows why an add failed, and holds the button while it is sent", async () => {
    await renderAdd({ error: "Could not add it.", submitting: true })

    expect(screen.getByTestId("vehicle-add-error").props.children).toBe("Could not add it.")
    expect(screen.getByTestId("vehicle-add-submit").props.accessibilityState?.disabled).toBe(true)
  })

  it("calls onCancel", async () => {
    const { onCancel } = await renderAdd()

    await fireEvent.press(screen.getByText("Cancel"))

    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
