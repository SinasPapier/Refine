// Rechenlogik für die Coding-Sessions: Zeiträume und Streak.
// Ohne React und ohne Datenbank, damit sie sich direkt testen lässt.

import { ausIso, isoDatum, tagePlus, wochenStart } from '../../lib/datum'

export type Zeitraum = 'heute' | 'woche' | 'monat' | 'quartal' | 'jahr' | 'alle'

export const ZEITRAEUME: { key: Zeitraum; label: string }[] = [
  { key: 'heute', label: 'Heute' },
  { key: 'woche', label: 'Woche' },
  { key: 'monat', label: 'Monat' },
  { key: 'quartal', label: 'Quartal' },
  { key: 'jahr', label: 'Jahr' },
  { key: 'alle', label: 'Gesamt' },
]

/**
 * Erster Tag des Zeitraums, in dem "heute" liegt, als ISO-Datum.
 * null bei "alle": dann gibt es keine Untergrenze.
 */
export function zeitraumStart(zeitraum: Zeitraum, heute: Date): string | null {
  const j = heute.getFullYear()
  const m = heute.getMonth()
  switch (zeitraum) {
    case 'heute':
      return isoDatum(heute)
    case 'woche':
      return isoDatum(wochenStart(heute))
    case 'monat':
      return isoDatum(new Date(j, m, 1))
    case 'quartal':
      return isoDatum(new Date(j, m - (m % 3), 1))
    case 'jahr':
      return isoDatum(new Date(j, 0, 1))
    case 'alle':
      return null
  }
}

export interface Streak {
  /** Tage in Folge bis heute (oder bis gestern, solange heute noch offen ist). */
  aktuell: number
  /** Längste Folge überhaupt. */
  laengste: number
  /** Ob heute schon eine Session erfasst ist. */
  heuteErledigt: boolean
}

/**
 * Streak aus den Tagen, an denen gecodet wurde.
 *
 * Ein Tag ohne Session bricht die Folge. Heute zählt aber erst als verpasst,
 * wenn der Tag vorbei ist: Wer gestern gecodet hat und heute noch nicht, hat
 * seinen Streak noch nicht verloren.
 */
export function berechneStreak(tage: string[], heute: Date): Streak {
  const menge = new Set(tage)
  const heuteIso = isoDatum(heute)
  const heuteErledigt = menge.has(heuteIso)

  // Aktuelle Folge: ab heute bzw. gestern rückwärts zählen.
  let aktuell = 0
  let tag = heuteErledigt ? heute : tagePlus(heute, -1)
  while (menge.has(isoDatum(tag))) {
    aktuell++
    tag = tagePlus(tag, -1)
  }

  // Längste Folge: sortierte Tage durchgehen, Lücken setzen den Zähler zurück.
  const sortiert = [...menge].sort()
  let laengste = 0
  let lauf = 0
  let vorher: string | null = null
  for (const iso of sortiert) {
    lauf = vorher !== null && isoDatum(tagePlus(ausIso(vorher), 1)) === iso ? lauf + 1 : 1
    laengste = Math.max(laengste, lauf)
    vorher = iso
  }

  return { aktuell, laengste, heuteErledigt }
}

export const ARTEN = {
  praxis: { label: 'Praxis', beschreibung: 'Selbst coden' },
  theorie: { label: 'Theorie', beschreibung: 'Tutorials, Vorlesungen, Lesen' },
} as const

/** Minuten je Art. */
export function aufteilung(
  eintraege: { art: 'praxis' | 'theorie'; dauer_minuten: number }[],
): { praxis: number; theorie: number } {
  const summe = { praxis: 0, theorie: 0 }
  for (const e of eintraege) summe[e.art] += e.dauer_minuten
  return summe
}

/**
 * Macht aus einer Eingabe einen sicheren Link (nur http/https), sonst null.
 * "youtube.com/watch?v=…" ohne Protokoll wird zu "https://youtube.com/…".
 */
export function sichererLink(eingabe: string | null | undefined): string | null {
  const text = (eingabe ?? '').trim()
  if (!text || /\s/.test(text)) return null
  const mitProtokoll = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const url = new URL(mitProtokoll)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    if (!url.hostname.includes('.')) return null
    return url.href.length <= 500 ? url.href : null
  } catch {
    return null
  }
}

/** Kurzform für die Anzeige: "youtube.com" */
export function linkName(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '')
  } catch {
    return link
  }
}
