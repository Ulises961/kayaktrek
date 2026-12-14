// The gear type a typed requirement name most likely means (M44). Pure, so mobile reuses it through
// `@shared/inventory/suggest`. It only proposes; the paddler picks.

import { GEAR_NATURE, type GearType } from "@/lib/dtos/gear-type"

const MAX_SUGGESTIONS = 3
// Words a requirement's name carries that say nothing about what the thing is.
const FILLER_WORDS = new Set([
  "a",
  "and",
  "extra",
  "for",
  "group",
  "my",
  "of",
  "second",
  "spare",
  "the",
])

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 2 && !FILLER_WORDS.has(word))
}

// Typing the start of a word matches it, and so does a plural of it.
function sameWord(typed: string, named: string): boolean {
  return (
    named.startsWith(typed) ||
    (named.length >= 3 && typed.startsWith(named) && typed.length - named.length <= 2)
  )
}

function score(typed: string[], name: string[]): { hits: number; coverage: number } {
  const squashed = typed.join("")
  // "towline" for "Tow line".
  if (squashed.length >= 3 && name.join("").startsWith(squashed))
    return { hits: typed.length, coverage: 1 }
  const hits = typed.filter((word) => name.some((named) => sameWord(word, named))).length
  const covered = name.filter((named) => typed.some((word) => sameWord(word, named))).length
  return { hits, coverage: name.length ? covered / name.length : 0 }
}

/** The shareable types closest to `text`: only those matching as many words as the best one. */
export function closestGearTypes(text: string, gearTypes: GearType[]): GearType[] {
  const typed = wordsOf(text)
  if (typed.length === 0) return []
  const scored = gearTypes
    .filter((gearType) => gearType.nature === GEAR_NATURE.SHAREABLE)
    .map((gearType) => ({ gearType, ...score(typed, wordsOf(gearType.name)) }))
    .filter((entry) => entry.hits > 0)
  const best = Math.max(0, ...scored.map((entry) => entry.hits))
  return scored
    .filter((entry) => entry.hits === best)
    .sort((a, b) => b.coverage - a.coverage || a.gearType.name.localeCompare(b.gearType.name))
    .slice(0, MAX_SUGGESTIONS)
    .map((entry) => entry.gearType)
}

/** The type `text` names in full, of either nature, or null. */
export function exactGearType(text: string, gearTypes: GearType[]): GearType | null {
  const typed = text.trim().toLowerCase()
  return gearTypes.find((gearType) => gearType.name.toLowerCase() === typed) ?? null
}
