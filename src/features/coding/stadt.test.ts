import { describe, expect, it } from 'vitest'
import { baueStadt, wahrzeichenNr, wahrzeichenStunden } from './stadt'

// Mittwoch, 16.12.2026 (lokale Zeit)
const heute = new Date(2026, 11, 16, 15, 30)
const s = (
  datum: string,
  dauer_minuten: number,
  art: 'praxis' | 'theorie' = 'praxis',
) => ({
  datum,
  dauer_minuten,
  art,
})

describe('baueStadt', () => {
  it('beginnt in der Woche der ersten Session und hat dahinter Bauland', () => {
    const stadt = baueStadt([s('2026-12-02', 30), s('2026-12-16', 30)], heute, 1)
    expect(stadt.wochen[0][0].datum).toBe('2026-11-30') // Montag
    expect(stadt.heuteWoche).toBe(2)
    expect(stadt.wochen[2][2]).toMatchObject({
      datum: '2026-12-16',
      heute: true,
      zukunft: false,
    })
    expect(stadt.wochen[2][3].zukunft).toBe(true)
    expect(stadt.wochen.length).toBeGreaterThan(stadt.heuteWoche + 5)
  })

  it('behält alte Häuser: Die Stadt wächst über Jahre weiter', () => {
    const stadt = baueStadt([s('2023-12-13', 45), s('2026-12-16', 30)], heute, 1)
    expect(stadt.heuteWoche).toBe(157)
    expect(stadt.wochen[0][2]).toMatchObject({ datum: '2023-12-13', praxis: 45 })
    expect(stadt.haeuser).toBe(2)
  })

  it('summiert je Tag getrennt nach Art', () => {
    const stadt = baueStadt(
      [s('2026-12-15', 40), s('2026-12-15', 20), s('2026-12-15', 30, 'theorie')],
      heute,
      1,
    )
    expect(stadt.wochen[0][1]).toMatchObject({ praxis: 60, theorie: 30 })
    expect(stadt.gesamtMinuten).toBe(90)
  })

  it('beleuchtet nur die laufende Serie, auch wenn heute noch fehlt', () => {
    const stadt = baueStadt(
      [s('2026-12-11', 30), s('2026-12-14', 30), s('2026-12-15', 30)],
      heute,
      2,
    )
    const hell = stadt.wochen.flat().filter((t) => t.leuchtet)
    expect(hell.map((t) => t.datum)).toEqual(['2026-12-14', '2026-12-15'])
  })

  it('kommt ohne Sessions und mit Mindestbreite zurecht', () => {
    const leer = baueStadt([], heute, 0, 12)
    expect(leer.heuteWoche).toBe(11)
    expect(leer.wahrzeichen).toEqual([])
    expect(leer.naechstes).toMatchObject({ art: 'wasserturm', restMinuten: 300 })
    expect(leer.wochen.flat().filter((t) => t.heute)).toHaveLength(1)
  })

  it('beschriftet Viertel nach Monaten, das Jahr steht am Anfang und im Januar', () => {
    const stadt = baueStadt([s('2025-11-05', 30)], new Date(2026, 1, 11), 0)
    expect(stadt.viertel.map((v) => v.name)).toEqual([
      'November 2025',
      'Dezember',
      'Januar 2026',
      'Februar',
    ])
  })
})

describe('Wahrzeichen', () => {
  it('stehen in der Woche, in der die Schwelle fiel', () => {
    const stadt = baueStadt([s('2026-11-03', 200), s('2026-11-10', 100)], heute, 0)
    expect(stadt.wahrzeichen).toHaveLength(1)
    expect(stadt.wahrzeichen[0]).toMatchObject({
      art: 'wasserturm',
      stunden: 5,
      woche: 1,
    })
    expect(stadt.naechstes).toMatchObject({ art: 'windrad', restMinuten: 300 })
  })

  it('halten Abstand, wenn mehrere auf einmal fallen', () => {
    const stadt = baueStadt([s('2026-12-15', 25 * 60)], heute, 1)
    expect(stadt.wahrzeichen.map((w) => w.woche)).toEqual([0, 3, 6])
    expect(stadt.naechstes.woche).toBe(9)
    expect(stadt.wochen.length).toBeGreaterThan(9)
  })

  it('gehen nie aus und werden immer größer', () => {
    const stunden = Array.from({ length: 300 }, (_, i) => wahrzeichenStunden(i))
    expect(stunden.slice(0, 7)).toEqual([5, 10, 25, 50, 100, 150, 200])
    expect(stunden.every((h, i) => i === 0 || h > stunden[i - 1])).toBe(true)
    expect(wahrzeichenNr(6)).toMatchObject({ name: 'Wasserturm 2', stunden: 200 })
  })
})
