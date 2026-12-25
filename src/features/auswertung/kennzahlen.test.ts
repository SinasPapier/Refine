import { describe, expect, it } from 'vitest'
import {
  betragVon,
  minutenZwischen,
  ohneTaetigkeit,
  vergleichszeitraum,
  zeitraumBeginn,
} from './kennzahlen'

const b = (
  datum: string,
  dauer_minuten: number,
  stundensatz: number | null,
  taetigkeit: string | null,
) => ({
  datum,
  dauer_minuten,
  stundensatz,
  taetigkeit,
})

describe('zeitraumBeginn', () => {
  it('liefert Monats- und Jahresanfang', () => {
    expect(zeitraumBeginn('monat', new Date(2026, 6, 15))).toBe('2026-07-01')
    expect(zeitraumBeginn('jahr', new Date(2026, 6, 15))).toBe('2026-01-01')
    expect(zeitraumBeginn('alle', new Date(2026, 6, 15))).toBeNull()
  })
})

describe('vergleichszeitraum', () => {
  it('reicht bis zum selben Tag des Vormonats', () => {
    expect(vergleichszeitraum('monat', new Date(2026, 6, 15))).toEqual({
      von: '2026-06-01',
      bis: '2026-06-15',
    })
  })
  it('kürzt auf den letzten Tag kurzer Monate', () => {
    expect(vergleichszeitraum('monat', new Date(2026, 2, 31))?.bis).toBe('2026-02-28')
  })
  it('springt im Januar ins Vorjahr', () => {
    expect(vergleichszeitraum('monat', new Date(2026, 0, 10))).toEqual({
      von: '2025-12-01',
      bis: '2025-12-10',
    })
  })
  it('vergleicht das Jahr bis zum selben Tag, auch am 29. Februar', () => {
    expect(vergleichszeitraum('jahr', new Date(2028, 1, 29))).toEqual({
      von: '2027-01-01',
      bis: '2027-02-28',
    })
  })
  it('entfällt bei "Gesamt"', () => {
    expect(vergleichszeitraum('alle', new Date())).toBeNull()
  })
})

describe('Summen', () => {
  const liste = [
    b('2026-07-01', 90, 80, 'beratung'),
    b('2026-07-02', 30, null, null),
    b('2026-07-03', 60, 50, 'gestaltung'),
  ]
  it('rechnet Beträge aus dem gebuchten Satz', () => {
    expect(betragVon(liste)).toBe(170)
  })
  it('zählt Zeit ohne Tätigkeit', () => {
    expect(ohneTaetigkeit(liste)).toEqual({ minuten: 30, anzahl: 1 })
  })
  it('schließt beide Grenzen ein', () => {
    expect(minutenZwischen(liste, '2026-07-01', '2026-07-02')).toBe(120)
  })
})
