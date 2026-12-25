// Stellt für die Übersicht je laufendem Projekt eine Auftragstasche zusammen.
// Ohne React und Datenbank, damit sich Reihenfolge und Fristen testen lassen.

import type {
  Arbeitszeit,
  Kunde,
  LaufendeZeit,
  Position,
  Projekt,
  Termin,
} from '../../lib/types'
import { formatDatum } from '../../lib/format'
import { ausIso } from '../../lib/datum'
import { betragVon } from './kennzahlen'

export interface Auftrag {
  projekt: Projekt
  kunde: Kunde
  /** Alle Positionen in der Reihenfolge des Projektdialogs. */
  positionen: Position[]
  /** Offene Deadlines, die früheste zuerst. */
  termine: Termin[]
  ueberfaellig: boolean
  /** Wer gerade die Uhr darauf laufen hat. */
  laeuftBei: string[]
  minuten: number
  betrag: number
}

export function baueAuftraege(daten: {
  kunden: Kunde[]
  projekte: Projekt[]
  positionen: Position[]
  termine: Termin[]
  zeiten: Arbeitszeit[]
  laufende: LaufendeZeit[]
  heute: string
}): Auftrag[] {
  const kunden = new Map(daten.kunden.filter((k) => !k.archiviert).map((k) => [k.id, k]))
  const positionen = gruppiert(daten.positionen)
  const termine = gruppiert(daten.termine)
  const zeiten = gruppiert(daten.zeiten)
  const laufende = gruppiert(daten.laufende)

  return daten.projekte
    .flatMap((projekt) => {
      const kunde = projekt.kunde_id ? kunden.get(projekt.kunde_id) : undefined
      if (!kunde || projekt.archiviert) return []
      const fristen = (termine.get(projekt.id) ?? [])
        .slice()
        .sort((a, b) => a.datum.localeCompare(b.datum))
      const gebucht = zeiten.get(projekt.id) ?? []
      return {
        projekt,
        kunde,
        positionen: (positionen.get(projekt.id) ?? [])
          .slice()
          .sort((a, b) => a.sortierung - b.sortierung),
        termine: fristen,
        ueberfaellig: fristen.length > 0 && fristen[0].datum < daten.heute,
        laeuftBei: (laufende.get(projekt.id) ?? []).map((l) => l.gesellschafter_id),
        minuten: gebucht.reduce((s, z) => s + z.dauer_minuten, 0),
        betrag: betragVon(gebucht),
      }
    })
    .sort(nachDringlichkeit)
}

/** Überfälliges zuerst, dann woran gerade gearbeitet wird, dann nach Frist. */
function nachDringlichkeit(a: Auftrag, b: Auftrag): number {
  const frist = (x: Auftrag) => x.termine[0]?.datum ?? '9999'
  return (
    Number(b.ueberfaellig) - Number(a.ueberfaellig) ||
    Number(b.laeuftBei.length > 0) - Number(a.laeuftBei.length > 0) ||
    frist(a).localeCompare(frist(b)) ||
    b.minuten - a.minuten ||
    a.projekt.name.localeCompare(b.projekt.name, 'de')
  )
}

function gruppiert<T extends { projekt_id: string | null }>(
  liste: T[],
): Map<string, T[]> {
  const map = new Map<string, T[]>()
  for (const x of liste) {
    if (!x.projekt_id) continue
    const gruppe = map.get(x.projekt_id)
    if (gruppe) gruppe.push(x)
    else map.set(x.projekt_id, [x])
  }
  return map
}

/** "3 Tage überfällig", "heute fällig", "bis Mittwoch", "bis 14.01.2027" */
export function fristText(datum: string, heute: string): string {
  // Runden wegen der Zeitumstellung: Ein Tag hat dann 23 oder 25 Stunden.
  const tage = Math.round((ausIso(datum).getTime() - ausIso(heute).getTime()) / 864e5)
  if (tage < -1) return `${-tage} Tage überfällig`
  if (tage === -1) return 'seit gestern überfällig'
  if (tage === 0) return 'heute fällig'
  if (tage === 1) return 'bis morgen'
  if (tage < 7)
    return `bis ${ausIso(datum).toLocaleDateString('de-DE', { weekday: 'long' })}`
  return `bis ${formatDatum(datum)}`
}

const ZAHLWORT = [
  'Kein',
  'Ein',
  'Zwei',
  'Drei',
  'Vier',
  'Fünf',
  'Sechs',
  'Sieben',
  'Acht',
  'Neun',
  'Zehn',
  'Elf',
  'Zwölf',
]

/** "Drei Aufträge laufen" – bis zwölf ausgeschrieben. */
export function auftragsTitel(anzahl: number): string {
  const zahl = ZAHLWORT[anzahl] ?? String(anzahl)
  return anzahl < 2 ? `${zahl} Auftrag läuft` : `${zahl} Aufträge laufen`
}
