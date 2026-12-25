import { describe, expect, it } from 'vitest'
import type { Kunde, Projekt, Termin } from '../../lib/types'
import { auftragsTitel, baueAuftraege, fristText } from './auftraege'

const heute = '2026-12-25' // Freitag
const kunde = (id: string, archiviert = false) => ({ id, name: id, archiviert }) as Kunde
const projekt = (id: string, archiviert = false, kunde_id = 'k1') =>
  ({ id, name: id, kunde_id, archiviert }) as Projekt
const termin = (projekt_id: string, datum: string) =>
  ({ id: projekt_id + datum, projekt_id, datum, titel: 'x' }) as Termin
const leer = { positionen: [], termine: [], zeiten: [], laufende: [], heute }

describe('baueAuftraege', () => {
  it('sortiert: überfällig, läuft gerade, nächste Frist, Rest', () => {
    const liste = baueAuftraege({
      ...leer,
      kunden: [kunde('k1')],
      projekte: ['rest', 'spaet', 'bald', 'laeuft', 'zuspaet'].map((id) => projekt(id)),
      termine: [
        termin('spaet', '2027-02-01'),
        termin('bald', '2026-12-27'),
        termin('zuspaet', '2027-03-01'),
        termin('zuspaet', '2026-12-22'),
      ],
      laufende: [
        {
          gesellschafter_id: 'u1',
          projekt_id: 'laeuft',
          beschreibung: null,
          taetigkeit: null,
          gestartet_am: '',
        },
      ],
    })
    expect(liste.map((a) => a.projekt.id)).toEqual([
      'zuspaet',
      'laeuft',
      'bald',
      'spaet',
      'rest',
    ])
    expect(liste[0].ueberfaellig).toBe(true)
    expect(liste[0].termine[0].datum).toBe('2026-12-22')
    expect(liste[1].laeuftBei).toEqual(['u1'])
  })

  it('lässt erledigte Projekte und archivierte Kunden weg', () => {
    const liste = baueAuftraege({
      ...leer,
      kunden: [kunde('k1'), kunde('alt', true)],
      projekte: [projekt('a'), projekt('b', true), projekt('c', false, 'alt')],
    })
    expect(liste.map((a) => a.projekt.id)).toEqual(['a'])
  })

  it('gilt am Tag der Frist noch nicht als überfällig', () => {
    const liste = baueAuftraege({
      ...leer,
      kunden: [kunde('k1')],
      projekte: [projekt('a')],
      termine: [termin('a', heute)],
    })
    expect(liste[0].ueberfaellig).toBe(false)
  })
})

describe('fristText', () => {
  it('beschreibt den Abstand zu heute', () => {
    expect(fristText('2026-12-22', heute)).toBe('3 Tage überfällig')
    expect(fristText('2026-12-24', heute)).toBe('seit gestern überfällig')
    expect(fristText('2026-12-25', heute)).toBe('heute fällig')
    expect(fristText('2026-12-26', heute)).toBe('bis morgen')
    expect(fristText('2026-12-30', heute)).toBe('bis Mittwoch')
    expect(fristText('2027-01-14', heute)).toBe('bis 14.01.2027')
  })

  it('verrechnet sich nicht bei der Zeitumstellung', () => {
    expect(fristText('2026-03-30', '2026-03-28')).toBe('bis Montag')
  })
})

describe('auftragsTitel', () => {
  it('schreibt kleine Zahlen aus', () => {
    expect(auftragsTitel(0)).toBe('Kein Auftrag läuft')
    expect(auftragsTitel(1)).toBe('Ein Auftrag läuft')
    expect(auftragsTitel(3)).toBe('Drei Aufträge laufen')
    expect(auftragsTitel(14)).toBe('14 Aufträge laufen')
  })
})
