// Rechenlogik der Coding-Stadt: Jeder Tag ist ein Grundstück, jede Session baut
// darauf. Ohne React, damit sie sich direkt testen lässt.
//
// Die Stadt hat bewusst kein Ende: Sie beginnt in der Woche der ersten Session,
// wächst jede Woche um einen Block, bekommt jeden Monat ein neues Viertel, und
// die Wahrzeichen folgen einer Regel statt einer festen Liste.

import { ausIso, isoDatum, MONATE, tagePlus, wochenStart } from '../../lib/datum'

export interface StadtTag {
  datum: string
  praxis: number
  theorie: number
  /** Gehört zur laufenden Serie – dann brennt in den Häusern Licht. */
  leuchtet: boolean
  heute: boolean
  /** Liegt nach heute: Bauland. */
  zukunft: boolean
}

export const WAHRZEICHEN = [
  { art: 'wasserturm', name: 'Wasserturm', dativ: 'zum Wasserturm' },
  { art: 'windrad', name: 'Windrad', dativ: 'zum Windrad' },
  { art: 'riesenrad', name: 'Riesenrad', dativ: 'zum Riesenrad' },
  { art: 'funkturm', name: 'Funkturm', dativ: 'zum Funkturm' },
  { art: 'sternwarte', name: 'Sternwarte', dativ: 'zur Sternwarte' },
  { art: 'ballon', name: 'Heißluftballon', dativ: 'zum Heißluftballon' },
] as const

export type WahrzeichenArt = (typeof WAHRZEICHEN)[number]['art']

export interface Wahrzeichen {
  art: WahrzeichenArt
  name: string
  dativ: string
  /** So viele Stunden insgesamt braucht es dafür. */
  stunden: number
  /** Spalte in der Stadt. */
  woche: number
}

export interface Stadt {
  /** Eine Spalte je Woche, Montag zuerst. Enthält am Ende etwas Bauland. */
  wochen: StadtTag[][]
  /** Spalte der laufenden Woche. */
  heuteWoche: number
  viertel: { woche: number; name: string }[]
  wahrzeichen: Wahrzeichen[]
  naechstes: Wahrzeichen & { restMinuten: number }
  gesamtMinuten: number
  haeuser: number
}

/** Die ersten kommen schnell, danach alle 50 Stunden eines – ohne Ende. */
export function wahrzeichenStunden(nummer: number): number {
  const anfang = [5, 10, 25, 50]
  return anfang[nummer] ?? (nummer - anfang.length + 2) * 50
}

export function wahrzeichenNr(nummer: number): Omit<Wahrzeichen, 'woche'> {
  const typ = WAHRZEICHEN[nummer % WAHRZEICHEN.length]
  const runde = Math.floor(nummer / WAHRZEICHEN.length) + 1
  const zusatz = runde > 1 ? ` ${runde}` : ''
  return {
    art: typ.art,
    name: typ.name + zusatz,
    dativ: typ.dativ + zusatz,
    stunden: wahrzeichenStunden(nummer),
  }
}

/** Wahrzeichen brauchen Platz: mindestens so viele Wochen Abstand. */
const ABSTAND = 3

export function baueStadt(
  sessions: { datum: string; dauer_minuten: number; art: 'praxis' | 'theorie' }[],
  heute: Date,
  /** Tage der laufenden Serie, rückwärts ab heute bzw. gestern. */
  serie: number,
  mindestWochen = 0,
  baulandWochen = 7,
): Stadt {
  const heuteIso = isoDatum(heute)
  const proTag = new Map<string, { praxis: number; theorie: number }>()
  for (const s of sessions) {
    const tag = proTag.get(s.datum) ?? { praxis: 0, theorie: 0 }
    tag[s.art] += s.dauer_minuten
    proTag.set(s.datum, tag)
  }

  const hell = new Set<string>()
  let tag = proTag.has(heuteIso) ? heute : tagePlus(heute, -1)
  for (let i = 0; i < serie; i++) {
    hell.add(isoDatum(tag))
    tag = tagePlus(tag, -1)
  }

  const tage = [...proTag.keys()].sort()
  const dieseWoche = wochenStart(heute)
  const erste =
    tage.length && tage[0] < heuteIso ? wochenStart(ausIso(tage[0])) : dieseWoche
  // Runden gleicht die Stunde aus, die bei der Zeitumstellung fehlt oder zu viel ist.
  const alter = Math.round((dieseWoche.getTime() - erste.getTime()) / (7 * 864e5))
  const heuteWoche = Math.max(alter, mindestWochen - 1, 0)
  const start = tagePlus(dieseWoche, -7 * heuteWoche)
  const spalte = (iso: string) =>
    Math.round((wochenStart(ausIso(iso)).getTime() - start.getTime()) / (7 * 864e5))

  // Wahrzeichen: Woche, in der die Gesamtzeit die Schwelle überschritten hat.
  const wahrzeichen: Wahrzeichen[] = []
  let gesamtMinuten = 0
  let letzte = -ABSTAND
  for (const iso of tage) {
    const t = proTag.get(iso)!
    gesamtMinuten += t.praxis + t.theorie
    for (;;) {
      const naechstes = wahrzeichenNr(wahrzeichen.length)
      if (gesamtMinuten < naechstes.stunden * 60) break
      letzte = Math.max(spalte(iso), letzte + ABSTAND)
      wahrzeichen.push({ ...naechstes, woche: letzte })
    }
  }
  const kommt = wahrzeichenNr(wahrzeichen.length)
  const naechstes = {
    ...kommt,
    woche: Math.max(heuteWoche + 2, letzte + ABSTAND),
    restMinuten: kommt.stunden * 60 - gesamtMinuten,
  }

  const anzahl = Math.max(heuteWoche + baulandWochen, naechstes.woche + 3) + 1
  const wochen: StadtTag[][] = []
  const viertel: Stadt['viertel'] = []
  for (let w = 0; w < anzahl; w++) {
    const woche: StadtTag[] = []
    for (let d = 0; d < 7; d++) {
      const datum = tagePlus(start, w * 7 + d)
      const iso = isoDatum(datum)
      woche.push({
        datum: iso,
        ...(proTag.get(iso) ?? { praxis: 0, theorie: 0 }),
        leuchtet: hell.has(iso),
        heute: iso === heuteIso,
        zukunft: iso > heuteIso,
      })
      if ((datum.getDate() === 1 || (w === 0 && d === 0)) && iso <= heuteIso) {
        const name = MONATE[datum.getMonth()]
        const jahr = datum.getMonth() === 0 || viertel.length === 0
        viertel.push({ woche: w, name: jahr ? `${name} ${datum.getFullYear()}` : name })
      }
    }
    wochen.push(woche)
  }
  // Angeschnittener erster Monat: Sein Schild stünde sonst auf dem nächsten.
  if (viertel.length > 1 && viertel[1].woche - viertel[0].woche < 3) {
    const [weg, neu] = viertel.splice(0, 2)
    const jahr = weg.name.match(/\d{4}$/)?.[0]
    viertel.unshift({
      ...neu,
      name: /\d{4}$/.test(neu.name) ? neu.name : `${neu.name} ${jahr}`,
    })
  }

  return {
    wochen,
    heuteWoche,
    viertel,
    wahrzeichen,
    naechstes,
    gesamtMinuten,
    haeuser: proTag.size,
  }
}
