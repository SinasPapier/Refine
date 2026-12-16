import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import type { CodingSession } from '../../lib/types'
import { formatDatum, formatDauer } from '../../lib/format'
import { useAuth } from '../auth/useAuth'
import { berechneStreak, zeitraumStart, ZEITRAEUME, type Zeitraum } from './auswertung'
import CodingDialog from './CodingDialog'
import Sterne from './Sterne'

function tageText(n: number): string {
  return n === 1 ? '1 Tag' : `${n} Tage`
}

/**
 * Persönliches Coding-Tagebuch. Die Datenbank liefert nur die eigenen
 * Einträge (Row Level Security), die anderen sehen davon nichts.
 */
export default function Coding() {
  const { session } = useAuth()
  const [sessions, setSessions] = useState<CodingSession[]>([])
  const [geladen, setGeladen] = useState(false)
  const [zeitraum, setZeitraum] = useState<Zeitraum>('woche')
  const [dialog, setDialog] = useState<null | CodingSession | 'neu'>(null)

  const laden = useCallback(async () => {
    if (!session) return
    const { data } = await supabase
      .from('coding_sessions')
      .select('*')
      // Doppelt gesichert: Die Datenbank filtert ohnehin auf das eigene Konto.
      .eq('nutzer_id', session.user.id)
      .order('datum', { ascending: false })
      .order('created_at', { ascending: false })
    setSessions((data as CodingSession[]) ?? [])
    setGeladen(true)
  }, [session])

  useEffect(() => {
    laden()
  }, [laden])

  const streak = useMemo(
    () => berechneStreak(sessions.map((s) => s.datum), new Date()),
    [sessions],
  )

  const gefiltert = useMemo(() => {
    const start = zeitraumStart(zeitraum, new Date())
    return start ? sessions.filter((s) => s.datum >= start) : sessions
  }, [sessions, zeitraum])

  const summe = gefiltert.reduce((s, x) => s + x.dauer_minuten, 0)
  const schnitt = gefiltert.length
    ? gefiltert.reduce((s, x) => s + x.bewertung, 0) / gefiltert.length
    : 0

  return (
    <div className="coding">
      <div className="seiten-kopf">
        <h1>Coding</h1>
        <button className="btn-primary" onClick={() => setDialog('neu')}>
          + Session erfassen
        </button>
      </div>
      <p className="muted">🔒 Nur für dich sichtbar.</p>

      <div className="kpi-row zwei">
        <div className="kpi">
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
            {gefiltert.length ? `${schnitt.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ★` : '—'}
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
                  <span className="nowrap">{formatDatum(s.datum)}</span>
                  <strong className="nowrap">{formatDauer(s.dauer_minuten)}</strong>
                  <Sterne wert={s.bewertung} />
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
          onSchliessen={() => setDialog(null)}
          onGespeichert={laden}
        />
      )}
    </div>
  )
}
