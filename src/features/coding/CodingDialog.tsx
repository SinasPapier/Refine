import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { CodingSession } from '../../lib/types'
import { formatDauer, parseDauerZuMinuten } from '../../lib/format'
import { heuteIso } from '../../lib/datum'
import { useToast } from '../../components/Toast'
import { minutenAlsText } from '../zeiten/ZeitDialog'
import Sterne from './Sterne'

const MAX_KOMMENTAR = 500

/** Anlegen und Bearbeiten einer Coding-Session. */
export default function CodingDialog({
  eintrag,
  onSchliessen,
  onGespeichert,
}: {
  /** null = neue Session */
  eintrag: CodingSession | null
  onSchliessen: () => void
  onGespeichert: () => void
}) {
  const toast = useToast()
  const [datum, setDatum] = useState(eintrag?.datum ?? heuteIso())
  const [dauer, setDauer] = useState(eintrag ? minutenAlsText(eintrag.dauer_minuten) : '')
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
    onGespeichert()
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
        <h2>{eintrag ? 'Session bearbeiten' : 'Coding-Session erfassen'}</h2>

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
            autoFocus
            required
          />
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
          ) : (
            <span />
          )}
          <div className="modal-rechts">
            <button type="button" className="btn-ghost" onClick={onSchliessen}>
              Abbrechen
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
