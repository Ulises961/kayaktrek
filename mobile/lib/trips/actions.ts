import { z } from "zod"
import { TRIP_STATE, TripFieldsSchema, TripSchema, type Trip, type TripFields } from "@shared/dtos/trip"
import {
  LogisticsFieldsSchema,
  LogisticsSchema,
  type Logistics,
  type LogisticsFields,
} from "@shared/dtos/logistics"

import { apiDelete, apiGet, apiPatch, apiPost, apiPut } from "../api/client"
import { getSession } from "../auth/session"

const TripsPageSchema = z.object({
  items: z.array(TripSchema),
  total: z.number(),
  page: z.number(),
  pages: z.number(),
})
export type TripsPage = z.infer<typeof TripsPageSchema>

// GET /api/v1/trip/<user_id>/all (backend/Resources/trip_resource.py) — paginated;
// WP2 only needs page 1 at the default page size, matching M9b's "validate the stack"
// scope rather than building pagination UI for a read-only proof.
export async function getTrips(): Promise<TripsPage> {
  const session = await getSession()
  if (!session) throw new Error("Not signed in")

  const raw = await apiGet<unknown>(`/api/trip/${session.userId}/all`)
  return TripsPageSchema.parse(raw)
}

// GET /api/v1/trip/<id> — full trip including the nested itinerary (days -> points)
// and travellers (vessel + emergency-contact fields already on TripMemberSchema), per
// backend/Resources/trip_resource.py's TripSchema dump. WP3's map, WP5's weather/sea
// (Day.weather/Day.sea), and WP6's crew manifest all come from this one fetch — only
// the shore contact (Logistics, not part of Trip) needs a separate call, below.
export async function getTrip(id: string): Promise<Trip> {
  const raw = await apiGet<unknown>(`/api/trip/${id}`)
  return TripSchema.parse(raw)
}

// POST /api/v1/trip/create (backend/Resources/trip_resource.py) — network-only, like web's
// createTrip. The caller becomes the trip's leader and the backend creates its empty
// itinerary, so the itinerary editor (M42) works on the new trip straight away.
// `TripFieldsSchema` is web's own form schema (lengths, no HTML tags, ISO dates, end on or
// after start), so a bad field fails here with web's message rather than as a server 400.
export async function createTrip(fields: TripFields): Promise<string> {
  const body = TripFieldsSchema.parse(fields)
  const created = await apiPost<{ id: string }>("/api/trip/create", body)
  return created.id
}

// PATCH /api/v1/trip/<id> — the leader's edit of the trip's own details (M43 WP3). Online-only:
// the offline queue takes only an extension while happening (mutation_queue_service). Only the
// fields given are sent, and the server checks an end against the stored start when only one
// of them travels. Web's own schema checks the rest before the request leaves.
export async function updateTrip(tripId: string, fields: TripFields): Promise<Trip> {
  const body = TripFieldsSchema.parse(fields)
  const raw = await apiPatch<unknown>(`/api/trip/${tripId}`, body)
  return TripSchema.parse(raw)
}

// PATCH /api/v1/day/<id> — dates one paddling day (M43 WP3). The server accepts any date, so
// the picker's bounds (lib/trips/day-date-bounds.ts) are what keep the days in order.
export async function updateDayDate(dayId: string, date: string): Promise<void> {
  await apiPatch(`/api/day/${dayId}`, { date })
}

// PUT /api/v1/logistics/<trip> — the shore contact, which only the leader may write. The route
// upserts the keys it is sent, so sending just these four leaves the shuttle fields as they
// were. Online-only, as web's float plan form is. A blank field goes as null: that is how the
// server clears one, and its email field refuses an empty string.
export async function saveShoreContact(tripId: string, fields: LogisticsFields): Promise<Logistics> {
  const body = Object.fromEntries(
    Object.entries(LogisticsFieldsSchema.parse(fields)).map(([key, value]) => [key, value === "" ? null : value]),
  )
  const raw = await apiPut<unknown>(`/api/logistics/${tripId}`, body)
  return LogisticsSchema.parse(raw)
}

// POST /api/v1/trip/<id>/state — the leader's forward-only transition, online-only on
// purpose (docs/adr/mobile-offline.md: the ADR keeps the state change itself off the offline
// queue, and starting is the moment the missed-checkpoint alert arms, so the server must
// have actually heard it). The server's own reason for a refusal travels in the message.
export async function startTrip(tripId: string): Promise<void> {
  await apiPost(`/api/trip/${tripId}/state`, { state: TRIP_STATE.HAPPENING })
}

// GET /api/v1/logistics/<tripId> — shore contact for the float plan (WP6). Returns
// `{}` when the trip has no logistics yet (backend/Resources/logistics_resource.py),
// which LogisticsSchema parses fine since every field is nullish/optional.
export async function getLogistics(tripId: string): Promise<Logistics> {
  const raw = await apiGet<unknown>(`/api/logistics/${tripId}`)
  return LogisticsSchema.parse(raw)
}

// Crew mutations (M30 WP2) — mirror frontend/lib/trips/actions.ts's inviteBuddy,
// cancelInvitation, removeMember. Throw on failure rather than the web action's
// {success, error} shape: mobile mutations follow lib/connections/actions.ts's
// convention of letting the call site's own try/catch surface the message.
export async function inviteBuddy(tripId: string, userId: string): Promise<void> {
  await apiPost(`/api/trip/${tripId}/invite`, { userId })
}

export async function cancelInvitation(tripId: string, inviteeId: string): Promise<void> {
  await apiDelete(`/api/trip/${tripId}/invite/${inviteeId}`)
}

export async function removeMember(tripId: string, userId: string): Promise<void> {
  await apiDelete(`/api/trip/${tripId}/member/${userId}`)
}

// POST /api/v1/day/<id>/weather/refresh (backend/Resources/sea_resource.py) — device-
// initiated forecast refresh (M9c WP5, docs/mobile/sync-protocol-spec.md §6.4). Queues a
// Celery task; it carries no completion signal, so the caller re-pulls after a short
// settle delay rather than awaiting this call's own resolution. Gated by
// PremiumEntitlementService, a closed-by-default self-hosted stub — a 403 here is
// expected, not exceptional, and its message ("Weather refresh requires a premium plan")
// is meant to be shown to the user as-is, same as the 429 cooldown message.
export async function refreshDayWeather(dayId: string): Promise<void> {
  await apiPost(`/api/day/${dayId}/weather/refresh`, {})
}
