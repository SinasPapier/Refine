import { useCallback, useEffect, useMemo, useState } from 'react'
import { Code2, ExternalLink, Flame, Lock, Pencil, Plus, Star } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import type { CodingLaeuft, CodingProjekt, CodingSession, SessionArt } from '../../lib/types'
import { formatDatum, formatDauer } from '../../lib/format'
import { isoDatum } from '../../lib/datum'
import { IconKnopf, Laedt, Leer } from '../../components/Bausteine'
import { useBestaetigung } from '../../components/Bestaetigung'
import { useToast } from '../../components/Toast'
import { useAuth } from '../auth/useAuth'
import {
  aktivitaetsRaster,
  ARTEN,
  aufteilung,
  berechneStreak,
  linkName,
  sichererLink,
  zeitraumStart,
  ZEITRAEUME,
  type Zeitraum,
} from './auswertung'
import CodingDialog, { type CodingVorgabe } from './CodingDialog'
import ArtIcon from './ArtIcon'
import CodingUhr from './CodingUhr'
import ProjekteDialog from './ProjekteDialog'
import Sterne from './Sterne'

function tageText(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`
}

const RASTER_WOCHEN = 18
const STUFEN_TEXT = ['keine Session', 'unter 30 Min.', '30–60 Min.', '1–2 Std.', '2 Std. und mehr']

/** Aktivität der letzten Wochen, eine Zelle pro Tag – wie das GitHub-Raster. */
function Aktivitaet({ sessions }: { sessions: CodingSession[] }) {
  const raster = useMemo(
    () => aktivitaetsRaster(sessions, new Date(), RASTER_WOCHEN),
    [sessions],
  )
  return (
    <div className="kpi coding-aktivitaet">
      <div className="kpi-label">Letzte {RASTER_WOCHEN} Wochen</div>
      <div className="raster" role="img" aria-label={`Coding-Aktivität der letzten ${RASTER_WOCHEN} Wochen`}>
        {raster.map((woche) => (
          <div className="raster-woche" key={woche[0].datum}>
            {woche.map((t) => (
              <span
                key={t.datum}
                className={t.zukunft ? 'raster-tag zukunft' : `raster-tag s${t.stufe}`}
                title={
                  t.zukunft
                    ? undefined
                    : `${formatDatum(t.datum)}: ${t.minuten ? formatDauer(t.minuten) : 'keine Session'}`
                }
              />
            ))}
          </div>
        ))}
      </div>
      <div className="raster-legende" aria-hidden>
        weniger
        {[0, 1, 2, 3, 4].map((s) => (
          <span key={s} className={`raster-tag s${s}`} title={STUFEN_TEXT[s]} />
        ))}
        mehr
      </div>
    </div>
  )
}

/** Verhältnis Praxis zu Theorie als geteilter Balken. */
function Aufteilung({ praxis, theorie }: { praxis: number; theorie: number }) {
  const gesamt = praxis + theorie
  const pPraxis = Math.round((praxis / gesamt) * 100)
  const pTheorie = 100 - pPraxis
  return (
    <div className="kpi coding-aufteilung">
      <div className="aufteilung-legende">
        <span>
          <span className="aufteilung-punkt art-praxis" aria-hidden />
          <ArtIcon art="praxis" /> Praxis <strong>{formatDauer(praxis)}</strong>
          <span className="muted"> · {pPraxis} %</span>
        </span>
        <span>
          <span className="aufteilung-punkt art-theorie" aria-hidden />
          <ArtIcon art="theorie" /> Theorie <strong>{formatDauer(theorie)}</strong>
          <span className="muted"> · {pTheorie} %</span>
        </span>
      </div>
      <div
        className="aufteilung-balken"
        role="img"
        aria-label={`Praxis ${pPraxis} Prozent, Theorie ${pTheorie} Prozent`}
      >
        {praxis > 0 && (
          <span
            className="aufteilung-teil art-praxis"
            style={{ flexGrow: praxis }}
            title={`Praxis: ${formatDauer(praxis)} (${pPraxis} %)`}
          />
        )}
        {theorie > 0 && (
          <span
            className="aufteilung-teil art-theorie"
            style={{ flexGrow: theorie }}
            title={`Theorie: ${formatDauer(theorie)} (${pTheorie} %)`}
          />
        )}
      </div>
    </div>
  )
}

/**
 * Stand des letzten Besuchs. Damit steht beim erneuten Öffnen sofort alles da,
 * statt kurz „0 Tage" zu zeigen; aktualisiert wird im Hintergrund.
 */
let letzterStand: {
  uid: string
  sessions: CodingSession[]
  projekte: CodingProjekt[]
  laeuft: CodingLaeuft | null
} | null = null

/** Filterwert für Sessions ohne Projekt. */
const OHNE_PROJEKT = '-'

/**
 * Persönliches Coding-Tagebuch. Die Datenbank liefert nur die eigenen
 * Einträge (Row Level Security), die anderen sehen davon nichts.
 */
export default function Coding() {
  const { session } = useAuth()
  const toast = useToast()
  const bestaetigen = useBestaetigung()
  const uid = session?.user.id
  const [gemerkt] = useState(() => (letzterStand?.uid === uid ? letzterStand : null))
  const [sessions, setSessions] = useState<CodingSession[]>(gemerkt?.sessions ?? [])
  const [projekte, setProjekte] = useState<CodingProjekt[]>(gemerkt?.projekte ?? [])
  const [laeuft, setLaeuft] = useState<CodingLaeuft | null>(gemerkt?.laeuft ?? null)
  const [geladen, setGeladen] = useState(gemerkt !== null)
  const [zeitraum, setZeitraum] = useState<Zeitraum>('woche')
  const [filterProjekt, setFilterProjekt] = useState('')
  const [filterArt, setFilterArt] = useState<'' | SessionArt>('')
  const [dialog, setDialog] = useState<null | CodingSession | 'neu'>(null)
  const [uhrDialog, setUhrDialog] = useState<CodingVorgabe | null>(null)
  const [projekteOffen, setProjekteOffen] = useState(false)

  const laden = useCallback(async () => {
    if (!uid) return
    // Doppelt gesichert: Die Datenbank filtert ohnehin auf das eigene Konto.
    const [s, p, l] = await Promise.all([
      supabase
        .from('coding_sessions')
        .select('*')
        .eq('nutzer_id', uid)
        .order('datum', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase.from('coding_projekte').select('*').eq('nutzer_id', uid).order('name'),
      supabase.from('coding_laeuft').select('*').eq('nutzer_id', uid).maybeSingle(),
    ])
    // Fehlt die Art (z. B. bevor das neue Schema eingespielt ist), gilt Praxis.
    const mitArt = <T extends { art?: SessionArt | null }>(x: T): T & { art: SessionArt } => ({
      ...x,
      art: x.art === 'theorie' ? 'theorie' : 'praxis',
    })
    const stand = {
      uid,
      sessions: ((s.data as CodingSession[]) ?? []).map(mitArt),
      projekte: (p.data as CodingProjekt[]) ?? [],
      laeuft: l.data ? mitArt(l.data as CodingLaeuft) : null,
    }
    letzterStand = stand
    setSessions(stand.sessions)
    setProjekte(stand.projekte)
    setLaeuft(stand.laeuft)
    setGeladen(true)
  }, [uid])

  useEffect(() => {
    laden()
  }, [laden])

  // Nach dem Ruhezustand oder von einem anderen Gerät aus kann sich die Uhr geändert haben.
  useEffect(() => {
    function beiRueckkehr() {
      if (document.visibilityState === 'visible') laden()
    }
    document.addEventListener('visibilitychange', beiRueckkehr)
    return () => document.removeEventListener('visibilitychange', beiRueckkehr)
  }, [laden])

  const projektName = useCallback(
    (id: string | null) => projekte.find((p) => p.id === id)?.name ?? null,
    [projekte],
  )

  async function uhrStarten(projektId: string | null, art: SessionArt) {
    const { error } = await supabase
      .from('coding_laeuft')
      .insert({ projekt_id: projektId, art })
    if (error) {
      toast('Die Stoppuhr konnte nicht gestartet werden.', 'fehler')
      return
    }
    laden()
  }

  function uhrStoppen() {
    if (!laeuft) return
    const start = new Date(laeuft.gestartet_am)
    const minuten = Math.max(1, Math.round((Date.now() - start.getTime()) / 60000))
    setUhrDialog({ datum: isoDatum(start), minuten, projektId: laeuft.projekt_id, art: laeuft.art })
  }

  async function uhrBeenden() {
    await supabase.from('coding_laeuft').delete().eq('nutzer_id', uid ?? '')
    await laden()
  }

  async function uhrVerwerfen() {
    const ja = await bestaetigen({
      titel: 'Gestoppte Zeit verwerfen?',
      text: 'Die Uhr wird angehalten und die Session nicht gespeichert.',
      knopf: 'Verwerfen',
    })
    if (!ja) return
    setUhrDialog(null)
    await uhrBeenden()
    toast('Stoppuhr verworfen.')
  }

  const streak = useMemo(
    () => berechneStreak(sessions.map((s) => s.datum), new Date()),
    [sessions],
  )

  const gefiltert = useMemo(() => {
    const start = zeitraumStart(zeitraum, new Date())
    return sessions.filter((s) => {
      if (start && s.datum < start) return false
      if (filterArt && s.art !== filterArt) return false
      if (filterProjekt === OHNE_PROJEKT) return s.projekt_id === null
      if (filterProjekt && s.projekt_id !== filterProjekt) return false
      return true
    })
  }, [sessions, zeitraum, filterProjekt, filterArt])

  const summe = gefiltert.reduce((s, x) => s + x.dauer_minuten, 0)
  const anteile = aufteilung(gefiltert)
  const schnitt = gefiltert.length
    ? gefiltert.reduce((s, x) => s + x.bewertung, 0) / gefiltert.length
    : 0

  // Im Filter nur Projekte, die aktiv sind oder schon Sessions haben.
  const filterProjekte = projekte.filter(
    (p) => !p.archiviert || sessions.some((s) => s.projekt_id === p.id),
  )

  const heuteIso = isoDatum(new Date())
  const heuteMinuten = sessions
    .filter((s) => s.datum === heuteIso)
    .reduce((sum, s) => sum + s.dauer_minuten, 0)
  const unterzeile = laeuft
    ? laeuft.art === 'praxis'
      ? 'Die Uhr läuft – viel Erfolg beim Coden!'
      : 'Die Uhr läuft – viel Spaß beim Lernen!'
    : streak.heuteErledigt
      ? `Heute schon ${formatDauer(heuteMinuten)} drangeblieben. Stark!`
      : streak.aktuell > 0
        ? `Noch keine Session heute – dein ${streak.aktuell}-Tage-Streak läuft bis Mitternacht.`
        : 'Bereit für die nächste Session?'

  return (
    <div className="coding">
      <header className="coding-hero">
        <div>
          <div className="coding-eyebrow">
            <Lock size={13} aria-hidden /> Nur für dich sichtbar
          </div>
          <h1 className="coding-titel">Coding &amp; Lernen</h1>
          <p className="coding-unterzeile">{geladen ? unterzeile : '\u00a0'}</p>
        </div>
        <div className="aktionen">
          <button className="btn-ghost" onClick={() => setProjekteOffen(true)}>
            Projekte
          </button>
          <button className="btn-primary" onClick={() => setDialog('neu')}>
            <Plus size={17} aria-hidden /> Nachtragen
          </button>
        </div>
      </header>

      {geladen ? (
        <CodingUhr
          laeuft={laeuft}
          projekte={projekte}
          onStart={uhrStarten}
          onStopp={uhrStoppen}
          onProjekteVerwalten={() => setProjekteOffen(true)}
        />
      ) : (
        <div className="timer-bar coding-uhr timer-platzhalter">
          <Laedt zeilen={1} />
        </div>
      )}

      <div className="coding-oben">
        <div className="kpi kpi-streak">
          <div className="kpi-label">Aktueller Streak</div>
          <div className="streak-zahl">
            <span className={streak.aktuell > 0 ? 'streak-flamme an' : 'streak-flamme'} aria-hidden>
              <Flame size={34} />
            </span>
            <span className="streak-wert">{geladen ? streak.aktuell : '–'}</span>
            <span className="streak-einheit">{streak.aktuell === 1 ? 'Tag' : 'Tage'}</span>
          </div>
          <div className="streak-rekord">
            Rekord: <strong>{geladen ? tageText(streak.laengste) : '–'}</strong>
          </div>
        </div>
        <Aktivitaet sessions={sessions} />
      </div>

      <div className="coding-filter">
        <div className="segmented">
          {ZEITRAEUME.map((z) => (
            <button
              key={z.key}
              className={zeitraum === z.key ? 'seg active' : 'seg'}
              onClick={() => setZeitraum(z.key)}
            >
              {z.label}
            </button>
          ))}
        </div>
        <select
          className="coding-projektfilter"
          value={filterProjekt}
          onChange={(e) => setFilterProjekt(e.target.value)}
          aria-label="Projekt filtern"
        >
          <option value="">Alle Projekte</option>
          {filterProjekte.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
          <option value={OHNE_PROJEKT}>Ohne Projekt</option>
        </select>
        <div className="segmented klein" role="group" aria-label="Art filtern">
          {(['', 'praxis', 'theorie'] as const).map((a) => (
            <button
              key={a || 'alle'}
              className={filterArt === a ? 'seg active' : 'seg'}
              onClick={() => setFilterArt(a)}
            >
              {a ? (
                <>
                  <ArtIcon art={a} /> {ARTEN[a].label}
                </>
              ) : (
                'Alles'
              )}
            </button>
          ))}
        </div>
      </div>

      {!filterArt && summe > 0 && <Aufteilung praxis={anteile.praxis} theorie={anteile.theorie} />}

      <div className="kpi-row drei">
        <div className="kpi">
          <div className="kpi-label">Zeit</div>
          <div className="kpi-value">{geladen ? formatDauer(summe) : '–'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Sessions</div>
          <div className="kpi-value">{geladen ? gefiltert.length : '–'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Ø Bewertung</div>
          <div className="kpi-value">
            {gefiltert.length ? (
              <>
                {schnitt.toLocaleString('de-DE', { maximumFractionDigits: 1 })}{' '}
                <Star size={20} className="stern an" fill="currentColor" aria-hidden />
              </>
            ) : (
              '—'
            )}
          </div>
        </div>
      </div>

      <div className="card">
        {!geladen ? (
          <Laedt />
        ) : gefiltert.length === 0 ? (
          <Leer icon={Code2} titel="Keine Sessions">
            {sessions.length === 0
              ? 'Starte oben die Uhr – die erste Session eröffnet deinen Streak.'
              : 'In diesem Zeitraum gibt es nichts – versuch einen anderen Filter.'}
          </Leer>
        ) : (
          <ul className="coding-liste">
            {gefiltert.map((s) => (
              <li key={s.id} className={`art-${s.art}`}>
                <div className="coding-kopf">
                  <span
                    className={`art-symbol art-${s.art}`}
                    title={ARTEN[s.art].label}
                    aria-label={ARTEN[s.art].label}
                  >
                    <ArtIcon art={s.art} />
                  </span>
                  <span className="coding-datum">{formatDatum(s.datum)}</span>
                  <strong className="coding-dauer">{formatDauer(s.dauer_minuten)}</strong>
                  <Sterne wert={s.bewertung} />
                  {projektName(s.projekt_id) && (
                    <span className="coding-projekt-chip">{projektName(s.projekt_id)}</span>
                  )}
                  <IconKnopf icon={Pencil} text="Session bearbeiten" onClick={() => setDialog(s)} />
                </div>
                {s.kommentar && <p className="coding-kommentar">{s.kommentar}</p>}
                {sichererLink(s.link) && (
                  <a
                    className="coding-link"
                    href={sichererLink(s.link)!}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {linkName(sichererLink(s.link)!)} öffnen <ExternalLink size={14} aria-hidden />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {dialog && (
        <CodingDialog
          eintrag={dialog === 'neu' ? null : dialog}
          projekte={projekte}
          onSchliessen={() => setDialog(null)}
          onGespeichert={laden}
        />
      )}

      {uhrDialog && (
        <CodingDialog
          eintrag={null}
          vorgabe={uhrDialog}
          projekte={projekte}
          onSchliessen={() => setUhrDialog(null)}
          onGespeichert={uhrBeenden}
          onVerwerfen={uhrVerwerfen}
        />
      )}

      {projekteOffen && (
        <ProjekteDialog
          projekte={projekte}
          onSchliessen={() => setProjekteOffen(false)}
          onGeaendert={laden}
        />
      )}
    </div>
  )
}
