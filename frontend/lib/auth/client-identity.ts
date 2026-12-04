import "server-only"
import { headers } from "next/headers"
import { forwardedClientHeaders } from "@/lib/auth/forwarded-headers"

/**
 * The current request's browser identity, for a server-side call to the backend.
 *
 * A server action or component calls the API from Node: the User-Agent the backend sees
 * describes our own server and the address is the datacentre's.
 */
export async function clientIdentityHeaders(): Promise<Record<string, string>> {
  // Checked first so that a deployment without forwarding never reads the request.
  if (!process.env.CLIENT_FORWARDING_SECRET) return {}

  return forwardedClientHeaders(await headers())
}
