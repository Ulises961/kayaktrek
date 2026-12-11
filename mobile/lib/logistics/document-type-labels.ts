import type { TravelDocumentType } from "@shared/dtos/travel-document"

export const DOCUMENT_TYPE_LABEL: Record<TravelDocumentType, string> = {
  accommodation: "Accommodation",
  transport: "Transport",
  insurance: "Insurance",
  permit: "Permit",
  other: "Other",
}
