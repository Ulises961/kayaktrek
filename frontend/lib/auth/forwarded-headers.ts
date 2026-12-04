/**
 * The headers that tell the backend about the browser behind a server-side request: who it
 * is for the sessions list, and its address so rate limits are counted per visitor rather
 * than once for the whole web app.
 *
 * Pure, so that `proxy.ts` (which holds the incoming request) and server components (which
 * read it from `next/headers`, see `client-identity.ts`) build the same set.
 *
 * The values do not travel under Cloudflare's own header names. Cloudflare rewrites those
 * on any request it proxies, and the frontend→backend hop goes through it, so ours would be
 * replaced by the server's.
 *
 * `X-Client-Forwarded` carries a shared secret the backend compares with `compare_digest`.
 * Without it the backend ignores every `X-Client-*` header, because otherwise anyone
 * calling the API directly could choose how their session appears in the one list a paddler
 * would use to spot a session that is not theirs, or dodge a rate limit.
 */
export function forwardedClientHeaders(incoming: Pick<Headers, "get">): Record<string, string> {
  const secret = process.env.CLIENT_FORWARDING_SECRET
  if (!secret) return {}

  const forwarded: Record<string, string> = { "X-Client-Forwarded": secret }

  // Cloudflare's headers on the *browser's* request — the one hop that actually saw the
  // paddler. Absent in local development, where there is no Cloudflare at all.
  const sources = {
    "X-Client-User-Agent": incoming.get("user-agent"),
    "X-Client-IP": incoming.get("cf-connecting-ip"),
    "X-Client-City": incoming.get("cf-ipcity"),
    "X-Client-Region": incoming.get("cf-region") ?? incoming.get("cf-ipregion"),
    "X-Client-Country": incoming.get("cf-ipcountry"),
  }
  for (const [name, value] of Object.entries(sources)) {
    if (value) forwarded[name] = value
  }

  return forwarded
}
