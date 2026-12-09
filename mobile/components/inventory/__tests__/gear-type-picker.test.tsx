import { fireEvent, render, screen } from "@testing-library/react-native"

import { GEAR_NATURE, type GearType } from "@shared/dtos/gear-type"

import { createGearType } from "../../../lib/inventory/actions"
import { GearTypePicker } from "../gear-type-picker"

jest.mock("../../../lib/inventory/actions", () => ({ createGearType: jest.fn() }))
const mockCreateGearType = createGearType as jest.Mock

const GEAR = { id: "cat-gear", slug: "gear", name: "Gear" }
const CAMPING = { id: "cat-camping", slug: "camping", name: "Camping" }

const PADDLE: GearType = {
  id: "type-paddle",
  slug: "paddle",
  name: "Paddle",
  nature: GEAR_NATURE.SHAREABLE,
  category: GEAR,
}
const TENT: GearType = {
  id: "type-tent",
  slug: "tent",
  name: "Tent / tarp",
  nature: GEAR_NATURE.SHAREABLE,
  category: CAMPING,
}
const PFD: GearType = {
  id: "type-pfd",
  slug: "pfd",
  name: "PFD (buoyancy aid)",
  nature: GEAR_NATURE.PERSONAL,
  category: GEAR,
}
const THROW_BAG: GearType = {
  id: "type-throw-bag",
  slug: "throw_bag",
  name: "Throw bag",
  nature: GEAR_NATURE.SHAREABLE,
  category: null,
}

async function renderPicker(props: Partial<React.ComponentProps<typeof GearTypePicker>> = {}) {
  const onChange = jest.fn()
  await render(
    <GearTypePicker
      gearTypes={[PADDLE, TENT, PFD]}
      value={null}
      onChange={onChange}
      label="Gear type"
      testID="type"
      {...props}
    />,
  )
  return onChange
}

async function open() {
  await fireEvent.press(screen.getByLabelText("Gear type"))
}

beforeEach(() => mockCreateGearType.mockReset())

describe("GearTypePicker", () => {
  it("says no type is chosen, or names the one that is", async () => {
    await renderPicker()
    expect(screen.getByText("Choose a type")).toBeTruthy()
  })

  it("names the chosen type", async () => {
    await renderPicker({ value: PADDLE.id })
    expect(screen.getByText("Type: Paddle")).toBeTruthy()
  })

  it("lists the types under their categories and hands back the one tapped", async () => {
    const onChange = await renderPicker()
    await open()

    expect(screen.getAllByTestId("type-group").map((label) => label.props.children)).toEqual([
      "Camping",
      "Gear",
    ])
    await fireEvent.press(screen.getByText("Tent / tarp"))

    expect(onChange).toHaveBeenCalledWith(TENT)
    expect(screen.queryByText("Choose what this is")).toBeNull()
  })

  it("leaves personal types out when only a shareable one will do", async () => {
    await renderPicker({ shareableOnly: true })
    await open()
    expect(screen.queryByText("PFD (buoyancy aid)")).toBeNull()
    expect(screen.getByText("Paddle")).toBeTruthy()
  })

  it("narrows the list to what is typed", async () => {
    await renderPicker()
    await open()
    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "pad")
    expect(screen.getByText("Paddle")).toBeTruthy()
    expect(screen.queryByText("Tent / tarp")).toBeNull()
  })

  it("clears the type with No type", async () => {
    const onChange = await renderPicker({ value: PADDLE.id })
    await open()
    await fireEvent.press(screen.getByText("No type"))
    expect(onChange).toHaveBeenCalledWith(null)
  })

  it("creates the type typed, with the nature chosen, and hands it back", async () => {
    mockCreateGearType.mockResolvedValue(THROW_BAG)
    const onChange = await renderPicker()
    await open()

    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "Throw bag")
    await fireEvent.press(screen.getByText("Personal"))
    await fireEvent.press(screen.getByText('Create "Throw bag"'))

    expect(mockCreateGearType).toHaveBeenCalledWith({ name: "Throw bag", nature: GEAR_NATURE.PERSONAL })
    expect(onChange).toHaveBeenCalledWith(THROW_BAG)
    expect(screen.queryByText("Choose what this is")).toBeNull()
  })

  it("does not offer to create a type whose name is already listed", async () => {
    await renderPicker()
    await open()
    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "paddle")
    expect(screen.queryByText('Create "paddle"')).toBeNull()
  })

  it("creates a shareable type without asking when only a shareable one will do", async () => {
    mockCreateGearType.mockResolvedValue(THROW_BAG)
    await renderPicker({ shareableOnly: true })
    await open()

    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "Throw bag")
    expect(screen.queryByText("Personal")).toBeNull()
    await fireEvent.press(screen.getByText('Create "Throw bag"'))

    expect(mockCreateGearType).toHaveBeenCalledWith({ name: "Throw bag", nature: GEAR_NATURE.SHAREABLE })
  })

  it("refuses an existing personal type the name turns out to name, when only a shareable one will do", async () => {
    mockCreateGearType.mockResolvedValue(PFD)
    const onChange = await renderPicker({ shareableOnly: true, gearTypes: [PADDLE] })
    await open()

    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "pfd (buoyancy aid)")
    await fireEvent.press(screen.getByText('Create "pfd (buoyancy aid)"'))

    expect(await screen.findByText(/PFD \(buoyancy aid\) is personal gear/)).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
  })

  it("says why a personal type typed in full is not on a shareable-only list", async () => {
    await renderPicker({ shareableOnly: true })
    await open()
    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "PFD (buoyancy aid)")
    expect(screen.getByText(/PFD \(buoyancy aid\) is personal gear/)).toBeTruthy()
    expect(screen.queryByText('Create "PFD (buoyancy aid)"')).toBeNull()
  })

  it("shows the server's refusal and stays open", async () => {
    mockCreateGearType.mockRejectedValue(new Error("A gear type's name contains invalid characters"))
    const onChange = await renderPicker()
    await open()

    await fireEvent.changeText(screen.getByPlaceholderText("Search, or name a new type"), "<b>")
    await fireEvent.press(screen.getByText('Create "<b>"'))

    expect(await screen.findByText("A gear type's name contains invalid characters")).toBeTruthy()
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getByText("Choose what this is")).toBeTruthy()
  })

  it("reads as quiet text inline: the type's name, or Set type", async () => {
    await renderPicker({ inline: true, value: PADDLE.id })
    expect(screen.getByLabelText("Gear type")).toHaveTextContent("Paddle")
  })

  it("offers Set type inline when no type is chosen", async () => {
    await renderPicker({ inline: true })
    expect(screen.getByLabelText("Gear type")).toHaveTextContent("Set type")
    await open()
    expect(screen.getByText("Choose what this is")).toBeTruthy()
  })

  it("cannot be opened while disabled", async () => {
    await renderPicker({ disabled: true })
    await open()
    expect(screen.queryByText("Choose what this is")).toBeNull()
  })
})
