import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { CodingLaeuft, CodingProjekt, CodingSession } from '../../lib/types'
import { formatDatum, formatDauer } from '../../lib/format'
import { isoDatum } from '../../lib/datum'
import { useToast } from '../../components/Toast'
import { useAuth } from '../auth/useAuth'
import { berechneStreak, zeitraumStart, ZEITRAEUME, type Zeitraum } from './auswertung'
import CodingDialog, { type CodingVorgabe } from './CodingDialog'
import CodingUhr from './CodingUhr'
import ProjekteDialog from './ProjekteDialog'
import Sterne from './Sterne'

function tageText(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`
}

/** Filterwert für Sessions ohne Projekt. */
const OHNE_PROJEKT = '-'

/**
 * Persönliches Coding-Tagebuch. Die Datenbank liefert nur die eigenen
 * Einträge (Row Level Security), die anderen sehen davon nichts.
 */
export default function Coding() {
  const { session } = useAuth()
  const toast = useToast()
  const uid = session?.user.id
  const [sessions, setSessions] = useState<CodingSession[]>([])
  const [projekte, setProjekte] = useState<CodingProjekt[]>([])
  const [laeuft, setLaeuft] = useState<CodingLaeuft | null>(null)
  const [geladen, setGeladen] = useState(false)
  const [zeitraum, setZeitraum] = useState<Zeitraum>('woche')
  const [filterProjekt, setFilterProjekt] = useState('')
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
    setSessions((s.data as CodingSession[]) ?? [])
    setProjekte((p.data as CodingProjekt[]) ?? [])
    setLaeuft((l.data as CodingLaeuft) ?? null)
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

  async function uhrStarten(projektId: string | null) {
    const { error } = await supabase
      .from('coding_laeuft')
      .insert({ projekt_id: projektId })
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
    setUhrDialog({ datum: isoDatum(start), minuten, projektId: laeuft.projekt_id })
  }

  async function uhrBeenden() {
    await supabase.from('coding_laeuft').delete().eq('nutzer_id', uid ?? '')
    await laden()
  }

  async function uhrVerwerfen() {
    if (!confirm('Die gestoppte Zeit verwerfen, ohne sie zu speichern?')) return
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
      if (filterProjekt === OHNE_PROJEKT) return s.projekt_id === null
      if (filterProjekt && s.projekt_id !== filterProjekt) return false
      return true
    })
  }, [sessions, zeitraum, filterProjekt])

  const summe = gefiltert.reduce((s, x) => s + x.dauer_minuten, 0)
  const schnitt = gefiltert.length
    ? gefiltert.reduce((s, x) => s + x.bewertung, 0) / gefiltert.length
    : 0

  // Im Filter nur Projekte, die aktiv sind oder schon Sessions haben.
  const filterProjekte = projekte.filter(
    (p) => !p.archiviert || sessions.some((s) => s.projekt_id === p.id),
  )

  return (
    <div className="coding">
      <CodingUhr
        laeuft={laeuft}
        projekte={projekte}
        onStart={uhrStarten}
        onStopp={uhrStoppen}
        onProjekteVerwalten={() => setProjekteOffen(true)}
      />

      <div className="seiten-kopf">
        <h1>Coding</h1>
        <div className="aktionen">
          <button className="btn-ghost" onClick={() => setProjekteOffen(true)}>
            Projekte
          </button>
          <button className="btn-primary" onClick={() => setDialog('neu')}>
            + Session nachtragen
          </button>
        </div>
      </div>
      <p className="muted">🔒 Nur für dich sichtbar.</p>

      <div className="kpi-row zwei">
        <div className="kpi kpi-streak">
          <div className="kpi-label">Aktueller Streak</div>
          <div className="kpi-value">
            {streak.aktuell > 0 ? '🔥 ' : ''}
            {tageText(streak.aktuell)}
          </div>
          {geladen && !streak.heuteErledigt && (
            <div className="muted small">
              {streak.aktuell > 0
                ? 'Heute noch nicht gecodet – Streak läuft bis Mitternacht.'
                : 'Heute eine Session erfassen, um zu starten.'}
            </div>
          )}
        </div>
        <div className="kpi">
          <div className="kpi-label">Längster Streak</div>
          <div className="kpi-value">{tageText(streak.laengste)}</div>
        </div>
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
      </div>

      <div className="kpi-row drei">
        <div className="kpi">
          <div className="kpi-label">Gecodet</div>
          <div className="kpi-value">{formatDauer(summe)}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Sessions</div>
          <div className="kpi-value">{gefiltert.length}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Ø Bewertung</div>
          <div className="kpi-value">
            {gefiltert.length ? (
              <>
                {schnitt.toLocaleString('de-DE', { maximumFractionDigits: 1 })}{' '}
                <span className="stern an">★</span>
              </>
            ) : (
              '—'
            )}
          </div>
        </div>
      </div>

      <div className="card">
        {!geladen ? (
          <p className="muted">Lädt…</p>
        ) : gefiltert.length === 0 ? (
          <p className="muted">Keine Sessions in diesem Zeitraum.</p>
        ) : (
          <ul className="coding-liste">
            {gefiltert.map((s) => (
              <li key={s.id}>
                <div className="coding-kopf">
                  <span>{formatDatum(s.datum)}</span>
                  <strong>{formatDauer(s.dauer_minuten)}</strong>
                  <Sterne wert={s.bewertung} />
                  {projektName(s.projekt_id) && (
                    <span className="coding-projekt-chip">{projektName(s.projekt_id)}</span>
                  )}
                  <button className="btn-ghost small" onClick={() => setDialog(s)}>
                    Bearbeiten
                  </button>
                </div>
                {s.kommentar && <p className="coding-kommentar">{s.kommentar}</p>}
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
