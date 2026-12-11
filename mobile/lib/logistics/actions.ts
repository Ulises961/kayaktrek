import { File } from "expo-file-system"

import {
  TravelDocumentSchema,
  type TravelDocument,
  type TravelDocumentFields,
} from "@shared/dtos/travel-document"
import {
  ShuttleVehicleSchema,
  type ShuttleVehicle,
  type ShuttleVehicleFields,
} from "@shared/dtos/shuttle-vehicle"

import { apiDelete, apiGet, apiPatch, apiPost, apiUpload } from "../api/client"

// Mobile port of frontend/lib/travel-documents/actions.ts and
// frontend/lib/shuttle/actions.ts (M30 WP2) — same endpoints, throw-on-failure
// convention (see lib/trips/actions.ts's crew mutations). A document's attached
// file is uploaded and removed here; opening it is lib/logistics/open-attachment.ts.

export async function getTravelDocuments(tripId: string): Promise<TravelDocument[]> {
  const raw = await apiGet<unknown[]>(`/api/travel-document/${tripId}/all`)
  return raw.map((d) => TravelDocumentSchema.parse(d))
}

export async function createTravelDocument(
  tripId: string,
  fields: Partial<TravelDocumentFields>,
): Promise<TravelDocument> {
  const raw = await apiPost<unknown>(`/api/travel-document/${tripId}/create`, fields)
  return TravelDocumentSchema.parse(raw)
}

export async function updateTravelDocument(
  documentId: string,
  fields: Partial<TravelDocumentFields>,
): Promise<TravelDocument> {
  const raw = await apiPatch<unknown>(`/api/travel-document/${documentId}`, fields)
  return TravelDocumentSchema.parse(raw)
}

export async function deleteTravelDocument(documentId: string): Promise<void> {
  await apiDelete(`/api/travel-document/${documentId}`)
}

// A file chosen on the phone, as the document picker returns it: already copied into the app's own
// cache, so `uri` can be read when the form is sent.
export type AttachmentFile = { uri: string; name: string; mimeType: string }

export async function uploadTravelDocumentAttachment(
  documentId: string,
  file: AttachmentFile,
): Promise<TravelDocument> {
  const form = new FormData()
  // Expo replaces the global fetch, and its form encoder refuses React Native's `{ uri, name, type }`
  // part: the file has to bring its own bytes. They are read from the cached copy when the request
  // is sent (so a retry after a token refresh reads them again), under the name and type the picker
  // checked, which is what the server's allowlist looks at. The cast is where the web `Blob` type
  // and this part disagree.
  const part = { name: file.name, type: file.mimeType, bytes: () => new File(file.uri).bytes() }
  form.append("file", part as unknown as Blob)
  const raw = await apiUpload<unknown>(`/api/travel-document/${documentId}/attachment`, form)
  return TravelDocumentSchema.parse(raw)
}

export async function deleteTravelDocumentAttachment(documentId: string): Promise<void> {
  await apiDelete(`/api/travel-document/${documentId}/attachment`)
}

export async function getShuttleVehicles(tripId: string): Promise<ShuttleVehicle[]> {
  const raw = await apiGet<unknown[]>(`/api/shuttle/${tripId}/all`)
  return raw.map((v) => ShuttleVehicleSchema.parse(v))
}

export async function createShuttleVehicle(
  tripId: string,
  fields: Partial<ShuttleVehicleFields>,
): Promise<void> {
  await apiPost(`/api/shuttle/${tripId}/create`, fields)
}

export async function updateShuttleVehicle(
  vehicleId: string,
  fields: Partial<ShuttleVehicleFields>,
): Promise<void> {
  await apiPatch(`/api/shuttle/vehicle/${vehicleId}`, fields)
}

export async function deleteShuttleVehicle(vehicleId: string): Promise<void> {
  await apiDelete(`/api/shuttle/vehicle/${vehicleId}`)
}

export async function addShuttlePassenger(vehicleId: string, tripMemberId: string): Promise<void> {
  await apiPost(`/api/shuttle/vehicle/${vehicleId}/passenger`, { tripMemberId })
}

export async function removeShuttlePassenger(vehicleId: string, memberId: string): Promise<void> {
  await apiDelete(`/api/shuttle/vehicle/${vehicleId}/passenger/${memberId}`)
}
