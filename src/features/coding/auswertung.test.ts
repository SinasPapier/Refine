import { describe, expect, it } from 'vitest'
import { gueltigerGithubName } from './github'
import {
  aktivitaetsRaster,
  aufteilung,
  berechneStreak,
  linkName,
  sichererLink,
  stufeFuer,
  zeitraumStart,
} from './auswertung'

// Mittwoch, 16.12.2026 (lokale Zeit)
const heute = new Date(2026, 11, 16, 15, 30)

describe('zeitraumStart', () => {
  it('liefert den Beginn des jeweiligen Zeitraums', () => {
    expect(zeitraumStart('heute', heute)).toBe('2026-12-16')
    expect(zeitraumStart('woche', heute)).toBe('2026-12-14') // Montag
    expect(zeitraumStart('monat', heute)).toBe('2026-12-01')
    expect(zeitraumStart('quartal', heute)).toBe('2026-10-01')
    expect(zeitraumStart('jahr', heute)).toBe('2026-01-01')
    expect(zeitraumStart('alle', heute)).toBeNull()
  })

  it('rechnet Quartale richtig', () => {
    expect(zeitraumStart('quartal', new Date(2026, 0, 31))).toBe('2026-01-01')
    expect(zeitraumStart('quartal', new Date(2026, 5, 30))).toBe('2026-04-01')
    expect(zeitraumStart('quartal', new Date(2026, 6, 1))).toBe('2026-07-01')
  })

  it('beginnt die Woche am Montag, auch sonntags', () => {
    expect(zeitraumStart('woche', new Date(2026, 11, 20))).toBe('2026-12-14')
  })
})

describe('berechneStreak', () => {
  it('ist 0 ohne Sessions', () => {
    expect(berechneStreak([], heute)).toEqual({ aktuell: 0, laengste: 0, heuteErledigt: false })
  })

  it('zählt Tage in Folge bis heute', () => {
    const s = berechneStreak(['2026-12-14', '2026-12-15', '2026-12-16'], heute)
    expect(s).toEqual({ aktuell: 3, laengste: 3, heuteErledigt: true })
  })

  it('hält den Streak, solange heute noch offen ist', () => {
    const s = berechneStreak(['2026-12-14', '2026-12-15'], heute)
    expect(s.aktuell).toBe(2)
    expect(s.heuteErledigt).toBe(false)
  })

  it('bricht nach einem ausgelassenen Tag ab', () => {
    const s = berechneStreak(['2026-12-13', '2026-12-14'], heute)
    expect(s.aktuell).toBe(0)
    expect(s.laengste).toBe(2)
  })

  it('zählt mehrere Sessions am selben Tag nur einmal', () => {
    const s = berechneStreak(['2026-12-16', '2026-12-16', '2026-12-15'], heute)
    expect(s.aktuell).toBe(2)
  })

  it('findet die längste Folge, auch über Monatsgrenzen', () => {
    const s = berechneStreak(
      ['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02', '2026-12-16'],
      heute,
    )
    expect(s.laengste).toBe(4)
    expect(s.aktuell).toBe(1)
  })

  it('zählt über den Wechsel zur Sommerzeit hinweg', () => {
    const s = berechneStreak(['2026-03-28', '2026-03-29', '2026-03-30'], new Date(2026, 2, 30))
    expect(s.aktuell).toBe(3)
  })
})

describe('gueltigerGithubName', () => {
  it('erlaubt normale Konto- und Organisationsnamen', () => {
    expect(gueltigerGithubName('SinasPapier')).toBe(true)
    expect(gueltigerGithubName('mein-konto-2')).toBe(true)
  })
  it('lehnt Pfade und Sonderzeichen ab', () => {
    expect(gueltigerGithubName('a/b')).toBe(false)
    expect(gueltigerGithubName('-start')).toBe(false)
    expect(gueltigerGithubName('doppel--strich')).toBe(false)
    expect(gueltigerGithubName('')).toBe(false)
  })
})

describe('aktivitaetsRaster', () => {
  it('baut Wochen von Montag bis Sonntag, die letzte ist die laufende', () => {
    const raster = aktivitaetsRaster([], heute, 3)
    expect(raster).toHaveLength(3)
    expect(raster[0][0].datum).toBe('2026-11-30')
    expect(raster[2][0].datum).toBe('2026-12-14')
    expect(raster[2][6].datum).toBe('2026-12-20')
    expect(raster[2][2].zukunft).toBe(false) // heute
    expect(raster[2][3].zukunft).toBe(true)
  })

  it('summiert mehrere Sessions eines Tages', () => {
    const raster = aktivitaetsRaster(
      [
        { datum: '2026-12-15', dauer_minuten: 40 },
        { datum: '2026-12-15', dauer_minuten: 30 },
        { datum: '2026-01-01', dauer_minuten: 500 }, // außerhalb
      ],
      heute,
      2,
    )
    expect(raster[1][1]).toMatchObject({ minuten: 70, stufe: 3 })
  })

  it('stuft die Minuten ein', () => {
    expect([0, 10, 30, 59, 60, 119, 120].map(stufeFuer)).toEqual([0, 1, 2, 2, 3, 3, 4])
  })
})

describe('aufteilung', () => {
  it('summiert Minuten je Art', () => {
    expect(
      aufteilung([
        { art: 'praxis', dauer_minuten: 60 },
        { art: 'theorie', dauer_minuten: 30 },
        { art: 'praxis', dauer_minuten: 15 },
      ]),
    ).toEqual({ praxis: 75, theorie: 30 })
  })
})

describe('sichererLink', () => {
  it('ergänzt https bei Eingaben ohne Protokoll', () => {
    expect(sichererLink('youtube.com/watch?v=abc')).toBe('https://youtube.com/watch?v=abc')
    expect(sichererLink('  https://www.udemy.com/kurs  ')).toBe('https://www.udemy.com/kurs')
  })
  it('lehnt gefährliche oder unsinnige Links ab', () => {
    expect(sichererLink('javascript:alert(1)')).toBeNull()
    expect(sichererLink('data:text/html,hallo')).toBeNull()
    expect(sichererLink('ftp://example.com')).toBeNull()
    expect(sichererLink('kein link')).toBeNull()
    expect(sichererLink('localhost')).toBeNull()
    expect(sichererLink('')).toBeNull()
  })
  it('zeigt den Seitennamen kurz an', () => {
    expect(linkName('https://www.youtube.com/watch?v=abc')).toBe('youtube.com')
  })
})
