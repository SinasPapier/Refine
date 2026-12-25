import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Clock, FolderOpen } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { Arbeitszeit, LaufendeZeit, Position, Termin } from '../../lib/types'
import { NAECHSTER_STATUS } from '../../lib/types'
import { Laedt, Leer } from '../../components/Bausteine'
import { useToast } from '../../components/Toast'
import { useAuth } from '../auth/useAuth'
import { formatDauer } from '../../lib/format'
import { heuteIso } from '../../lib/datum'
import { useProfiles } from '../profile/ProfileProvider'
import { useStammdaten } from '../stammdaten/StammdatenProvider'
import PositionenDialog from '../kunden/PositionenDialog'
import Auftragstasche, { euro } from './Auftragstasche'
import { auftragsTitel, baueAuftraege, fristText } from './auftraege'
import {
  betragVon,
  minutenZwischen,
  ohneTaetigkeit,
  vergleichszeitraum,
  zeitraumBeginn,
  type Zeitraum,
} from './kennzahlen'

/**
 * Wie lange eine erledigte Position noch stehen bleibt.
 *
 * Ohne diese Wartezeit verschwände die Zeile im selben Moment, in dem man sie
 * anklickt – man sähe nicht, ob man die richtige erwischt hat. So bleibt sie
 * sichtbar erledigt stehen, und ein weiterer Klick nimmt es zurück.
 */
const COOLDOWN_SEKUNDEN = 10

/** So viele Taschen liegen offen da, der Rest auf Knopfdruck. */
const TASCHEN = 6

export default function Dashboard({ onZeiten }: { onZeiten: () => void }) {
  const toast = useToast()
  const { session } = useAuth()
  const { nameVon, farbeVon } = useProfiles()
  const { kunden, kundeVonProjekt, projekte } = useStammdaten()
  const [zeiten, setZeiten] = useState<Arbeitszeit[]>([])
  const [laufende, setLaufende] = useState<LaufendeZeit[]>([])
  const [termine, setTermine] = useState<Termin[]>([])
  const [positionen, setPositionen] = useState<Position[]>([])
  const [geladen, setGeladen] = useState(false)
  const [zeitraum, setZeitraum] = useState<Zeitraum>('monat')
  const [alleTaschen, setAlleTaschen] = useState(false)
  const [offenesProjekt, setOffenesProjekt] = useState<string | null>(null)

  /** Erledigte Positionen, die noch stehen: Kennung → Ablaufzeitpunkt. */
  const [wartend, setWartend] = useState<Record<string, number>>({})
  /** Laufende Timer, damit ein erneuter Klick sie abbrechen kann. */
  const timer = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  /** Sekundentakt für die Restanzeige – läuft nur, solange etwas wartet. */
  const [, tick] = useState(0)

  const laden = useCallback(async () => {
    const [z, l, t, pos] = await Promise.all([
      supabase.from('arbeitszeiten').select('*'),
      supabase.from('laufende_zeiten').select('*'),
      // Alle offenen Deadlines, auch die verstrichenen: Gerade die dürfen auf
      // der Übersicht nicht fehlen.
      supabase.from('termine').select('*').eq('erledigt', false).order('datum'),
      supabase.from('positionen').select('*'),
    ])
    setZeiten((z.data as Arbeitszeit[]) ?? [])
    setLaufende((l.data as LaufendeZeit[]) ?? [])
    setTermine((t.data as Termin[]) ?? [])
    setPositionen((pos.data as Position[]) ?? [])
    setGeladen(true)
  }, [])

  useEffect(() => {
    laden()
  }, [laden])

  const gefiltert = useMemo(() => {
    const beginn = zeitraumBeginn(zeitraum, new Date())
    return beginn ? zeiten.filter((z) => z.datum >= beginn) : zeiten
  }, [zeiten, zeitraum])

  const gesamt = gefiltert.reduce((s, z) => s + z.dauer_minuten, 0)
  const betrag = betragVon(gefiltert)
  const unzugeordnet = ohneTaetigkeit(gefiltert)

  /** Mehr oder weniger als im gleichen Abschnitt davor; null = kein Vergleich. */
  const unterschied = useMemo(() => {
    const davor = vergleichszeitraum(zeitraum, new Date())
    if (!davor) return null
    const minuten = minutenZwischen(zeiten, davor.von, davor.bis)
    return minuten > 0 ? gesamt - minuten : null
  }, [zeiten, zeitraum, gesamt])

  const proPerson = useMemo(() => {
    const map = new Map<string, number>()
    for (const z of gefiltert) {
      map.set(z.gesellschafter_id, (map.get(z.gesellschafter_id) ?? 0) + z.dauer_minuten)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [gefiltert])

  const proKunde = useMemo(() => {
    const map = new Map<string, number>()
    for (const z of gefiltert) {
      const key = kundeVonProjekt(z.projekt_id)?.id ?? '—'
      map.set(key, (map.get(key) ?? 0) + z.dauer_minuten)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1])
  }, [gefiltert, kundeVonProjekt])

  function kundeName(id: string): string {
    if (id === '—') return 'Ohne Projekt/Kunde'
    return kunden.find((k) => k.id === id)?.name ?? 'Unbekannt'
  }

  /**
   * Schaltet den Status weiter: offen → in Arbeit → erledigt → offen.
   *
   * Eine eben erledigte Position bleibt noch stehen (siehe COOLDOWN_SEKUNDEN),
   * danach zählt sie nur noch in „3 von 5 erledigt" mit.
   */
  const statusWeiter = useCallback(
    async (pos: Position) => {
      const neu = NAECHSTER_STATUS[pos.status]

      // erledigt_am, status_von und status_am setzt der Trigger.
      const { error } = await supabase
        .from('positionen')
        .update({ status: neu })
        .eq('id', pos.id)
      if (error) {
        toast('Status konnte nicht geändert werden.', 'fehler')
        return
      }

      setPositionen((liste) =>
        liste.map((p) =>
          p.id === pos.id
            ? {
                ...p,
                status: neu,
                status_von: session?.user.id ?? p.status_von,
                status_am: new Date().toISOString(),
              }
            : p,
        ),
      )

      // Ein noch laufender Countdown gehört in jedem Fall abgebrochen: Beim
      // Weiterschalten auf "offen" ist das die Rücknahme des Fehlgriffs, beim
      // erneuten Erledigen beginnt die Wartezeit von vorn.
      clearTimeout(timer.current[pos.id])
      delete timer.current[pos.id]

      if (neu === 'erledigt') {
        setWartend((w) => ({ ...w, [pos.id]: Date.now() + COOLDOWN_SEKUNDEN * 1000 }))
        timer.current[pos.id] = setTimeout(() => {
          setWartend(({ [pos.id]: _weg, ...rest }) => rest)
          delete timer.current[pos.id]
        }, COOLDOWN_SEKUNDEN * 1000)
      } else {
        setWartend(({ [pos.id]: _weg, ...rest }) => rest)
      }
    },
    [toast, session],
  )

  // Beim Verlassen der Seite alle Countdowns beenden. Ohne das liefe ein
  // Timeout weiter und schriebe in einen nicht mehr vorhandenen Zustand.
  useEffect(() => {
    const laufende = timer.current
    return () => {
      Object.values(laufende).forEach(clearTimeout)
    }
  }, [])

  // Sekundentakt für die Restanzeige – nur solange überhaupt etwas wartet.
  const esWartetEtwas = Object.keys(wartend).length > 0
  useEffect(() => {
    if (!esWartetEtwas) return
    const i = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(i)
  }, [esWartetEtwas])

  /** Verbleibende Sekunden, bis die Zeile verschwindet. */
  const restSekunden = (id: string): number | null => {
    const ende = wartend[id]
    if (!ende) return null
    return Math.max(0, Math.ceil((ende - Date.now()) / 1000))
  }

  const heute = heuteIso()
  const auftraege = useMemo(
    () =>
      baueAuftraege({
        kunden,
        projekte,
        positionen,
        termine,
        zeiten: gefiltert,
        laufende,
        heute,
      }),
    [kunden, projekte, positionen, termine, gefiltert, laufende, heute],
  )
  const gezeigt = alleTaschen ? auftraege : auftraege.slice(0, TASCHEN)
  const geoeffnet = auftraege.find((a) => a.projekt.id === offenesProjekt)

  const ohneAuftrag = termine.filter((t) => !t.projekt_id)
  const zeitraumText =
    zeitraum === 'monat'
      ? 'diesen Monat'
      : zeitraum === 'jahr'
        ? 'dieses Jahr'
        : 'insgesamt'

  return (
    <div>
      <header className="seiten-kopf">
        <div>
          <h1>{auftragsTitel(auftraege.length)}</h1>
          {geladen ? (
            <p className="uebersicht-summe">
              <strong>{formatDauer(gesamt)}</strong> für <strong>{euro(betrag)}</strong>{' '}
              {zeitraumText}
              {unterschied !== null &&
                `, ${formatDauer(Math.abs(unterschied))} ${unterschied >= 0 ? 'mehr' : 'weniger'} als ${
                  zeitraum === 'monat' ? 'im Vormonat' : 'im Vorjahr'
                } um diese Zeit`}
            </p>
          ) : (
            <p className="uebersicht-summe">&nbsp;</p>
          )}
        </div>
        <div className="segmented">
          {(['monat', 'jahr', 'alle'] as Zeitraum[]).map((z) => (
            <button
              key={z}
              className={zeitraum === z ? 'seg active' : 'seg'}
              aria-pressed={zeitraum === z}
              onClick={() => setZeitraum(z)}
            >
              {z === 'monat' ? 'Monat' : z === 'jahr' ? 'Jahr' : 'Gesamt'}
            </button>
          ))}
        </div>
      </header>

      {auftraege.length > 0 ? (
        <div className="taschen">
          {gezeigt.map((a) => (
            <Auftragstasche
              key={a.projekt.id}
              auftrag={a}
              heute={heute}
              geladen={geladen}
              nameVon={nameVon}
              restSekunden={restSekunden}
              onStatus={statusWeiter}
              onOeffnen={() => setOffenesProjekt(a.projekt.id)}
            />
          ))}
        </div>
      ) : (
        geladen && (
          <Leer icon={FolderOpen} titel="Noch keine Auftragstaschen">
            Lege unter „Kunden &amp; Projekte" ein Projekt an, dann liegt es hier bereit.
          </Leer>
        )
      )}
      {auftraege.length > TASCHEN && (
        <button
          className="btn-ghost taschen-mehr"
          onClick={() => setAlleTaschen(!alleTaschen)}
        >
          {alleTaschen
            ? 'Nur die dringendsten zeigen'
            : `${auftraege.length - TASCHEN} weitere Aufträge zeigen`}
        </button>
      )}

      {geladen && unzugeordnet.anzahl > 0 && (
        <div className="hinweis-streifen">
          <span>
            {formatDauer(unzugeordnet.minuten)}{' '}
            {unzugeordnet.minuten === 60 ? 'zählt' : 'zählen'} mit 0 €, weil die Tätigkeit
            fehlt.
          </span>
          <button type="button" onClick={onZeiten}>
            Zu den Arbeitszeiten
          </button>
        </div>
      )}

      {ohneAuftrag.length > 0 && (
        <section className="card">
          <h2>Deadlines ohne Auftrag</h2>
          <ul className="deadline-liste">
            {ohneAuftrag.slice(0, 5).map((t) => (
              <li key={t.id} className={t.datum < heute ? 'ueberfaellig' : undefined}>
                <span className="deadline-titel">{t.titel}</span>
                <strong>{fristText(t.datum, heute)}</strong>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="dash-grid">
        <div className="card">
          <h2>Stunden pro Person</h2>
          {!geladen ? (
            <Laedt zeilen={3} />
          ) : proPerson.length === 0 ? (
            <Leer icon={Clock} titel="Noch keine Zeiten in diesem Zeitraum" />
          ) : (
            <BalkenListe
              rows={proPerson.map(([id, min]) => ({
                label: nameVon(id),
                minuten: min,
                farbe: farbeVon(id),
              }))}
              max={gesamt}
            />
          )}
        </div>

        <div className="card">
          <h2>Stunden pro Kunde</h2>
          {!geladen ? (
            <Laedt zeilen={3} />
          ) : proKunde.length === 0 ? (
            <Leer icon={Clock} titel="Noch keine Zeiten in diesem Zeitraum" />
          ) : (
            <BalkenListe
              rows={proKunde.map(([id, min]) => ({ label: kundeName(id), minuten: min }))}
              max={gesamt}
            />
          )}
        </div>
      </div>

      {geoeffnet && (
        <PositionenDialog
          projekt={geoeffnet.projekt}
          kunde={geoeffnet.kunde}
          onSchliessen={() => setOffenesProjekt(null)}
          onGeaendert={laden}
        />
      )}
    </div>
  )
}

function BalkenListe({
  rows,
  max,
}: {
  rows: { label: string; minuten: number; farbe?: string }[]
  max: number
}) {
  return (
    <ul className="balken-liste">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="balken-kopf">
            <span>{r.label}</span>
            <strong>{formatDauer(r.minuten)}</strong>
          </div>
          <div className="balken-track">
            <div
              className="balken-fill"
              style={{
                width: max > 0 ? `${(r.minuten / max) * 100}%` : '0%',
                background: r.farbe,
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}
