import { isoToPickerDate, pickerDateToIso } from "../picker-date"

// Android's Material date dialog counts a day as midnight UTC. Reading or writing it in the
// phone's own zone shifts the day by one for anyone east or west of Greenwich, so the pair is
// pinned to UTC.
describe("picker dates", () => {
  it("turns a stored day into the midnight UTC the dialog expects", () => {
    expect(isoToPickerDate("2026-12-05").toISOString()).toBe("2026-12-05T00:00:00.000Z")
  })

  it("reads the day the dialog returns, whatever time of day it carries", () => {
    expect(pickerDateToIso(new Date("2026-12-05T00:00:00.000Z"))).toBe("2026-12-05")
    expect(pickerDateToIso(new Date("2026-12-05T23:59:00.000Z"))).toBe("2026-12-05")
  })

  it("round-trips every day, including the first and last of a month and year", () => {
    for (const iso of ["2026-01-01", "2026-02-28", "2028-02-29", "2026-12-31"]) {
      expect(pickerDateToIso(isoToPickerDate(iso))).toBe(iso)
    }
  })
})
