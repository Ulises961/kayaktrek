// Android's Material date dialog (via @expo/ui) counts a calendar day as midnight UTC, both in
// what it is given and in what it returns. Going through the phone's own zone would shift the
// day by one for anyone away from Greenwich, so the stored `YYYY-MM-DD` and the dialog's `Date`
// are converted in UTC, the way web's `addDaysIso` does its day arithmetic.
export function isoToPickerDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`)
}

export function pickerDateToIso(date: Date): string {
  return date.toISOString().slice(0, 10)
}
