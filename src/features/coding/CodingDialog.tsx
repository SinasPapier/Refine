import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { CodingProjekt, CodingSession } from '../../lib/types'
import { formatDauer, parseDauerZuMinuten } from '../../lib/format'
import { heuteIso } from '../../lib/datum'
import { useToast } from '../../components/Toast'
import { minutenAlsText } from '../zeiten/ZeitDialog'
import Sterne from './Sterne'

const MAX_KOMMENTAR = 500

/** Vorbelegung, wenn die Session aus der Stoppuhr kommt. */
export interface CodingVorgabe {
  datum: string
  minuten: number
  projektId: string | null
}

/** Anlegen und Bearbeiten einer Coding-Session. */
export default function CodingDialog({
  eintrag,
  vorgabe,
  projekte,
  onSchliessen,
  onGespeichert,
  onVerwerfen,
}: {
  /** null = neue Session */
  eintrag: CodingSession | null
  vorgabe?: CodingVorgabe
  projekte: CodingProjekt[]
  onSchliessen: () => void
  onGespeichert: () => void | Promise<void>
  /** Nur bei der Stoppuhr: Zeit nicht speichern und Uhr anhalten. */
  onVerwerfen?: () => void
}) {
  const toast = useToast()
  const [datum, setDatum] = useState(eintrag?.datum ?? vorgabe?.datum ?? heuteIso())
  const [dauer, setDauer] = useState(() => {
    if (eintrag) return minutenAlsText(eintrag.dauer_minuten)
    if (vorgabe) return minutenAlsText(vorgabe.minuten)
    return ''
  })
  const [projektId, setProjektId] = useState(eintrag?.projekt_id ?? vorgabe?.projektId ?? '')
  const [bewertung, setBewertung] = useState(eintrag?.bewertung ?? 0)
  const [kommentar, setKommentar] = useState(eintrag?.kommentar ?? '')
  const [speichert, setSpeichert] = useState(false)

  async function speichern(e: FormEvent) {
    e.preventDefault()
    const minuten = parseDauerZuMinuten(dauer)
    if (minuten === null || minuten <= 0 || minuten > 24 * 60) {
      toast('Dauer bitte als "1:30" oder "1,5" angeben (höchstens 24 Stunden).', 'fehler')
      return
    }
    if (bewertung < 1) {
      toast('Bitte 1 bis 5 Sterne vergeben.', 'fehler')
      return
    }

    setSpeichert(true)
    // nutzer_id setzt die Datenbank selbst (auth.uid()).
    const felder = {
      datum,
      dauer_minuten: minuten,
      bewertung,
      kommentar: kommentar.trim() || null,
      projekt_id: projektId || null,
    }
    const { error } = eintrag
      ? await supabase.from('coding_sessions').update(felder).eq('id', eintrag.id)
      : await supabase.from('coding_sessions').insert(felder)
    setSpeichert(false)

    if (error) {
      toast('Speichern fehlgeschlagen.', 'fehler')
      return
    }
    toast(eintrag ? 'Session geändert.' : `${formatDauer(minuten)} Coding erfasst.`)
    await onGespeichert()
    onSchliessen()
  }

  async function loeschen() {
    if (!eintrag) return
    if (!confirm('Diese Session löschen?')) return
    const { error } = await supabase.from('coding_sessions').delete().eq('id', eintrag.id)
    if (error) {
      toast('Löschen fehlgeschlagen.', 'fehler')
      return
    }
    toast('Session gelöscht.')
    onGespeichert()
    onSchliessen()
  }

  return (
    <div className="modal-hintergrund" onClick={onSchliessen}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={speichern}>
        <h2>
          {eintrag ? 'Session bearbeiten' : vorgabe ? 'Wie war die Session?' : 'Coding-Session erfassen'}
        </h2>

        <label>
          Datum
          <input
            type="date"
            value={datum}
            max={heuteIso()}
            onChange={(e) => setDatum(e.target.value)}
            required
          />
        </label>

        <label>
          Dauer (z.&nbsp;B. 1:30 oder 1,5)
          <input
            value={dauer}
            onChange={(e) => setDauer(e.target.value)}
            placeholder="1:30"
            autoFocus={!vorgabe}
            required
          />
        </label>

        <label>
          Projekt
          <select value={projektId} onChange={(e) => setProjektId(e.target.value)}>
            <option value="">— ohne Projekt —</option>
            {projekte
              .filter((p) => !p.archiviert || p.id === projektId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.archiviert ? ' (archiviert)' : ''}
                </option>
              ))}
          </select>
        </label>

        <div className="feld">
          <span className="feld-label">Wie lief es?</span>
          <Sterne wert={bewertung} onChange={setBewertung} />
        </div>

        <label>
          Warum diese Bewertung?
          <textarea
            value={kommentar}
            onChange={(e) => setKommentar(e.target.value)}
            maxLength={MAX_KOMMENTAR}
            placeholder="z. B. Bug endlich gefunden, gut im Flow"
          />
        </label>

        <div className="modal-aktionen">
          {eintrag ? (
            <button type="button" className="btn-ghost danger" onClick={loeschen}>
              Löschen
            </button>
          ) : onVerwerfen ? (
            <button type="button" className="btn-ghost danger" onClick={onVerwerfen}>
              Verwerfen
            </button>
          ) : (
            <span />
          )}
          <div className="modal-rechts">
            <button type="button" className="btn-ghost" onClick={onSchliessen}>
              {onVerwerfen ? 'Weiterlaufen' : 'Abbrechen'}
            </button>
            <button className="btn-primary" type="submit" disabled={speichert}>
              {speichert ? 'Speichert…' : 'Speichern'}
            </button>
          </div>
        </div>
      </form>
    </div>
  )
}
