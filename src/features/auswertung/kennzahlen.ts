import { isoDatum } from '../../lib/datum'

export type Zeitraum = 'monat' | 'jahr' | 'alle'

interface Buchung {
  datum: string
  dauer_minuten: number
  stundensatz: number | null
  taetigkeit: string | null
}

/** Erster Tag des Zeitraums, null = unbegrenzt. */
export function zeitraumBeginn(zeitraum: Zeitraum, heute: Date): string | null {
  if (zeitraum === 'alle') return null
  return isoDatum(
    new Date(heute.getFullYear(), zeitraum === 'monat' ? heute.getMonth() : 0, 1),
  )
}

/**
 * Der vergleichbare Abschnitt davor: vom 1. bis zum selben Tag des Vormonats
 * bzw. Vorjahres. Ein ganzer Vormonat gegen einen halben laufenden sähe am
 * 10. immer nach Rückgang aus.
 */
export function vergleichszeitraum(
  zeitraum: Zeitraum,
  heute: Date,
): { von: string; bis: string } | null {
  if (zeitraum === 'alle') return null
  const jahr = heute.getFullYear() - (zeitraum === 'jahr' ? 1 : 0)
  const monat = heute.getMonth() - (zeitraum === 'monat' ? 1 : 0)
  // Tag 0 des Folgemonats = letzter Tag: fängt den 31. und den 29. Februar ab.
  const letzter = new Date(jahr, monat + 1, 0).getDate()
  return {
    von: isoDatum(new Date(jahr, zeitraum === 'monat' ? monat : 0, 1)),
    bis: isoDatum(new Date(jahr, monat, Math.min(heute.getDate(), letzter))),
  }
}

export function minutenZwischen(buchungen: Buchung[], von: string, bis: string): number {
  return buchungen
    .filter((b) => b.datum >= von && b.datum <= bis)
    .reduce((s, b) => s + b.dauer_minuten, 0)
}

/** Betrag aus dem beim Buchen festgehaltenen Satz – wie in der Abrechnung. */
export function betragVon(buchungen: Buchung[]): number {
  return buchungen.reduce((s, b) => s + ((b.stundensatz ?? 0) * b.dauer_minuten) / 60, 0)
}

/** Zeit ohne Tätigkeit: steht mit 0 € in der Abrechnung und will zugeordnet werden. */
export function ohneTaetigkeit(buchungen: Buchung[]): {
  minuten: number
  anzahl: number
} {
  const offen = buchungen.filter((b) => !b.taetigkeit)
  return { minuten: offen.reduce((s, b) => s + b.dauer_minuten, 0), anzahl: offen.length }
}
