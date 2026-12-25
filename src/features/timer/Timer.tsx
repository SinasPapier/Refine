import { useCallback, useEffect, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { LaufendeZeit } from '../../lib/types'
import { formatDatum, formatDauer, parseDauerZuMinuten } from '../../lib/format'
import { isoDatum, uhrzeit } from '../../lib/datum'
import { pruefeBuchung } from '../../lib/pruefung'
import { useToast } from '../../components/Toast'
import { Laedt } from '../../components/Bausteine'
import Dialog from '../../components/Dialog'
import { useBestaetigung } from '../../components/Bestaetigung'
import { useAuth } from '../auth/useAuth'
import { useStammdaten } from '../stammdaten/StammdatenProvider'
import { DauerFeld, ZuordnungFelder, type Zuordnung } from '../zeiten/ZeitFelder'

/** Ab hier weist die Leiste sichtbar darauf hin, dass die Uhr lange läuft. */
export const WARNGRENZE_MINUTEN = 6 * 60

/**
 * Ab hier gehen wir von einer vergessenen Uhr aus: Beim Öffnen der App
 * erscheint dann von selbst die Nachfrage. Gebucht wird trotzdem nie
 * automatisch – eine falsche Buchung ohne Zutun wäre schlimmer als eine
 * offene Uhr.
 */
const NACHFRAGE_GRENZE_MINUTEN = 10 * 60

function stoppuhrAnzeige(sekunden: number): string {
  const h = Math.floor(sekunden / 3600)
  const m = Math.floor((sekunden % 3600) / 60)
  const s = sekunden % 60
  const zwei = (n: number) => String(n).padStart(2, '0')
  return `${zwei(h)}:${zwei(m)}:${zwei(s)}`
}

export default function Timer({
  onGebucht,
  onGestartet,
  versteckt = false,
}: {
  onGebucht?: () => void
  onGestartet?: () => void
  /** Im Coding-Bereich: läuft weiter, zeigt aber nichts an. */
  versteckt?: boolean
}) {
  const { session } = useAuth()
  const {
    aktiveKunden,
    projekteVonKunde,
    projektName,
    kundeVonProjekt,
    saetze,
    satzVon,
    bezeichnungVon,
    istInternesProjekt,
  } = useStammdaten()
  const toast = useToast()
  const bestaetigen = useBestaetigung()

  const [laufend, setLaufend] = useState<LaufendeZeit | null>(null)
  const [geladen, setGeladen] = useState(false)
  const [jetzt, setJetzt] = useState(() => Date.now())

  // Eingaben für den Start
  const [kundeId, setKundeId] = useState('')
  const [projektId, setProjektId] = useState('')
  const [taetigkeit, setTaetigkeit] = useState('')

  // Stopp-Dialog
  const [dialog, setDialog] = useState<null | {
    minuten: number
    start: string
    ende: string
  }>(null)
  const [dialogDauer, setDialogDauer] = useState('')
  const [zuordnung, setZuordnung] = useState<Zuordnung>({
    kundeId: '',
    projektId: '',
    taetigkeit: '',
    beschreibung: '',
  })
  const [speichert, setSpeichert] = useState(false)
  // Verhindert, dass die Nachfrage bei jedem Neuladen der Daten erneut aufgeht.
  const nachgefragt = useRef(false)

  const uid = session?.user.id

  const laden = useCallback(async () => {
    if (!uid) return
    const { data } = await supabase
      .from('laufende_zeiten')
      .select('*')
      .eq('gesellschafter_id', uid)
      .maybeSingle()
    setLaufend((data as LaufendeZeit) ?? null)
    setGeladen(true)
  }, [uid])

  useEffect(() => {
    laden()
  }, [laden])

  // Sekundentakt nur, solange die Uhr läuft.
  const tickRef = useRef<number | null>(null)
  useEffect(() => {
    if (!laufend) {
      if (tickRef.current) window.clearInterval(tickRef.current)
      return
    }
    setJetzt(Date.now())
    tickRef.current = window.setInterval(() => setJetzt(Date.now()), 1000)
    return () => {
      if (tickRef.current) window.clearInterval(tickRef.current)
    }
  }, [laufend, kundeVonProjekt])

  // Kommt der Rechner aus dem Ruhezustand, kann die Uhr veraltet sein.
  useEffect(() => {
    function beiRueckkehr() {
      if (document.visibilityState === 'visible') laden()
    }
    document.addEventListener('visibilitychange', beiRueckkehr)
    return () => document.removeEventListener('visibilitychange', beiRueckkehr)
  }, [laden])

  /**
   * Kundenwechsel: Die Projektwahl passt nicht mehr und wird zurückgesetzt.
   * Bei einem internen Kunden ist "Internes" der sinnvolle Vorschlag; eine
   * bewusst abweichende Auswahl bleibt möglich.
   */
  function kundeGewaehlt(neu: string) {
    setKundeId(neu)
    setProjektId('')
    if (aktiveKunden.find((k) => k.id === neu)?.intern) setTaetigkeit('intern')
  }

  async function starten() {
    if (!uid) return
    const { error } = await supabase.from('laufende_zeiten').insert({
      gesellschafter_id: uid,
      projekt_id: projektId || null,
      taetigkeit: taetigkeit || null,
    })
    if (error) {
      toast('Die Uhr konnte nicht gestartet werden.', 'fehler')
      return
    }
    laden()
    onGestartet?.()
  }

  const stoppenVorbereiten = useCallback(() => {
    if (!laufend) return
    const start = new Date(laufend.gestartet_am)
    const ende = new Date()
    const minuten = Math.max(1, Math.round((ende.getTime() - start.getTime()) / 60000))
    setDialog({ minuten, start: laufend.gestartet_am, ende: ende.toISOString() })
    setDialogDauer(`${Math.floor(minuten / 60)}:${String(minuten % 60).padStart(2, '0')}`)
    setZuordnung({
      kundeId: kundeVonProjekt(laufend.projekt_id)?.id ?? '',
      projektId: laufend.projekt_id ?? '',
      taetigkeit: laufend.taetigkeit ?? '',
      beschreibung: laufend.beschreibung ?? '',
    })
  }, [laufend, kundeVonProjekt])

  // Läuft die Uhr beim Öffnen schon ungewöhnlich lange, wurde vermutlich das
  // Stoppen vergessen. Dann einmal von selbst nachfragen.
  useEffect(() => {
    if (!laufend || nachgefragt.current) return
    const minuten = (Date.now() - new Date(laufend.gestartet_am).getTime()) / 60000
    if (minuten > NACHFRAGE_GRENZE_MINUTEN) {
      nachgefragt.current = true
      stoppenVorbereiten()
    }
  }, [laufend, stoppenVorbereiten])

  async function buchen() {
    if (!uid || !dialog) return
    const minuten = parseDauerZuMinuten(dialogDauer)
    if (minuten === null || minuten <= 0) {
      toast('Dauer bitte als "1:30" oder "1,5" angeben.', 'fehler')
      return
    }
    setSpeichert(true)
    const { error } = await supabase.from('arbeitszeiten').insert({
      gesellschafter_id: uid,
      projekt_id: zuordnung.projektId || null,
      datum: isoDatum(new Date(dialog.start)),
      dauer_minuten: minuten,
      beschreibung: zuordnung.beschreibung.trim() || null,
      start_zeit: dialog.start,
      end_zeit: dialog.ende,
      taetigkeit: zuordnung.taetigkeit || null,
      // Satz bewusst kopieren: spätere Satzänderungen sollen alte Buchungen
      // nicht rückwirkend verändern.
      stundensatz: satzVon(zuordnung.taetigkeit),
    })
    if (error) {
      setSpeichert(false)
      toast('Der Eintrag konnte nicht gespeichert werden.', 'fehler')
      return
    }
    await supabase.from('laufende_zeiten').delete().eq('gesellschafter_id', uid)
    setSpeichert(false)
    setDialog(null)
    setLaufend(null)
    toast(`${formatDauer(minuten)} erfasst.`)
    onGebucht?.()
  }

  async function verwerfen() {
    if (!uid) return
    const ja = await bestaetigen({
      titel: 'Laufende Zeit verwerfen?',
      text: 'Die Uhr wird angehalten und die Zeit nicht gespeichert.',
      knopf: 'Verwerfen',
    })
    if (!ja) return
    await supabase.from('laufende_zeiten').delete().eq('gesellschafter_id', uid)
    setDialog(null)
    setLaufend(null)
    toast('Verworfen.')
  }

  if (versteckt) return null
  // Gleich hohe Leiste als Platzhalter, sonst springt die Seite nach dem Laden.
  if (!geladen) {
    return (
      <div className="timer-bar timer-platzhalter">
        <Laedt zeilen={1} />
      </div>
    )
  }

  const sekunden = laufend
    ? Math.max(0, Math.floor((jetzt - new Date(laufend.gestartet_am).getTime()) / 1000))
    : 0
  const laeuftLange = sekunden / 60 > WARNGRENZE_MINUTEN
  const projekteDesKunden = kundeId ? projekteVonKunde(kundeId) : []

  // Über Mitternacht wird auf den Starttag gebucht – das ist gewollt, aber
  // sonst nicht ersichtlich.
  const ueberMitternacht =
    dialog !== null && isoDatum(new Date(dialog.start)) !== isoDatum(new Date(dialog.ende))

  const dialogMinuten = parseDauerZuMinuten(dialogDauer)
  const dialogHinweis =
    dialogMinuten !== null && dialogMinuten > 0
      ? pruefeBuchung(dialogMinuten, dialog ? isoDatum(new Date(dialog.start)) : '')
      : null

  return (
    <>
      <div
        className={
          laufend ? `timer-bar aktiv${laeuftLange ? ' warnung' : ''}` : 'timer-bar'
        }
      >
        {laufend ? (
          <>
            <span className="timer-uhr">{stoppuhrAnzeige(sekunden)}</span>
            <span className="timer-info">
              {laeuftLange && (
                <strong className="timer-warntext">
                  Läuft seit {formatDauer(Math.floor(sekunden / 60))} – Stoppen vergessen?{' '}
                </strong>
              )}
              <strong>{projektName(laufend.projekt_id)}</strong>
              <span>
                {[
                  kundeVonProjekt(laufend.projekt_id)?.name,
                  laufend.taetigkeit && bezeichnungVon(laufend.taetigkeit),
                  laufend.beschreibung,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </span>
            </span>
            <button className="btn-stop" onClick={stoppenVorbereiten}>
              <Square size={14} fill="currentColor" aria-hidden /> Stopp
            </button>
          </>
        ) : (
          <>
            <select
              className="timer-kunde"
              value={kundeId}
              onChange={(e) => kundeGewaehlt(e.target.value)}
              title="Kunde"
            >
              <option value="">Kunde wählen</option>
              {aktiveKunden.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
            <select
              className="timer-projekt"
              value={projektId}
              onChange={(e) => {
                setProjektId(e.target.value)
                if (istInternesProjekt(e.target.value)) setTaetigkeit('intern')
              }}
              disabled={!kundeId}
              title={kundeId ? 'Projekt' : 'Zuerst einen Kunden wählen'}
            >
              <option value="">
                {!kundeId
                  ? 'Projekt'
                  : projekteDesKunden.length === 0
                    ? 'Keine Projekte'
                    : 'Projekt wählen'}
              </option>
              {projekteDesKunden.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select
              className="timer-satz"
              value={taetigkeit}
              onChange={(e) => setTaetigkeit(e.target.value)}
              title="Stundensatz"
            >
              <option value="">Tätigkeit</option>
              {saetze.map((s) => (
                <option key={s.schluessel} value={s.schluessel}>
                  {s.bezeichnung} · {s.satz} €
                </option>
              ))}
            </select>
            <button className="btn-start" onClick={starten}>
              <Play size={15} fill="currentColor" aria-hidden /> Starten
            </button>
            {kundeId && projekteDesKunden.length === 0 && (
              <span className="timer-hinweis">
                Für diesen Kunden gibt es noch kein Projekt – unter „Kunden &amp;
                Projekte" anlegen.
              </span>
            )}
          </>
        )}
      </div>

      {dialog && (
        <Dialog
          titel="Zeit erfassen"
          onSchliessen={() => setDialog(null)}
          onAbsenden={(e) => {
            e.preventDefault()
            buchen()
          }}
          links={
            <button type="button" className="btn-ghost danger" onClick={verwerfen}>
              Verwerfen
            </button>
          }
          aktionen={
            <>
              <button type="button" className="btn-ghost" onClick={() => setDialog(null)}>
                Weiterlaufen
              </button>
              <button className="btn-primary" type="submit" disabled={speichert}>
                {speichert ? 'Speichert…' : dialogHinweis ? 'Trotzdem speichern' : 'Speichern'}
              </button>
            </>
          }
        >
          {dialog.minuten > WARNGRENZE_MINUTEN && (
            <div className="hinweis-warnung">
              Die Uhr lief {formatDauer(dialog.minuten)} – gestartet am{' '}
              {formatDatum(isoDatum(new Date(dialog.start)))} um {uhrzeit(dialog.start)} Uhr.
              Wurde das Stoppen vergessen? Korrigiere die Dauer unten auf die tatsächlich
              gearbeitete Zeit.
            </div>
          )}

          {ueberMitternacht && (
            <div className="hinweis-info">
              Die Uhr lief über Mitternacht. Der Eintrag wird auf den Starttag (
              {formatDatum(isoDatum(new Date(dialog.start)))}) gebucht.
            </div>
          )}

          <DauerFeld wert={dialogDauer} onChange={setDialogDauer} />
          <ZuordnungFelder
            wert={zuordnung}
            onChange={(felder) => setZuordnung((alt) => ({ ...alt, ...felder }))}
          />
          {dialogHinweis && <div className="hinweis-warnung">{dialogHinweis}</div>}
        </Dialog>
      )}
    </>
  )
}
