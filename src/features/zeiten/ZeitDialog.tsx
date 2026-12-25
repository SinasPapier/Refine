import { useMemo, useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { Arbeitszeit } from '../../lib/types'
import { formatDauer, parseDauerZuMinuten } from '../../lib/format'
import { heuteIso } from '../../lib/datum'
import { pruefeBuchung } from '../../lib/pruefung'
import { useToast } from '../../components/Toast'
import Dialog from '../../components/Dialog'
import { useBestaetigung } from '../../components/Bestaetigung'
import { useAuth } from '../auth/useAuth'
import { useStammdaten } from '../stammdaten/StammdatenProvider'
import { DatumFeld, DauerFeld, ZuordnungFelder, type Zuordnung } from './ZeitFelder'

/** Minuten -> "1:30" für die Eingabefelder. */
export function minutenAlsText(m: number): string {
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/**
 * Dialog zum Anlegen und Bearbeiten eines Zeiteintrags.
 * Wird von der Zeitenliste und vom Kalender genutzt.
 */
export default function ZeitDialog({
  eintrag,
  vorgabeDatum,
  onSchliessen,
  onGespeichert,
}: {
  /** null = neuer Eintrag */
  eintrag: Arbeitszeit | null
  vorgabeDatum?: string
  onSchliessen: () => void
  onGespeichert: () => void
}) {
  const { session } = useAuth()
  const { kundeVonProjekt, satzVon } = useStammdaten()
  const toast = useToast()
  const bestaetigen = useBestaetigung()

  // Ausgangszustand merken, damit "Speichern" erst bei echten Änderungen greift.
  const start = useMemo(
    () => ({
      datum: eintrag?.datum ?? vorgabeDatum ?? heuteIso(),
      dauer: eintrag ? minutenAlsText(eintrag.dauer_minuten) : '',
      projektId: eintrag?.projekt_id ?? '',
      taetigkeit: eintrag?.taetigkeit ?? '',
      beschreibung: eintrag?.beschreibung ?? '',
    }),
    [eintrag, vorgabeDatum],
  )

  const [datum, setDatum] = useState(start.datum)
  const [dauer, setDauer] = useState(start.dauer)
  // Kunde wird aus dem Projekt abgeleitet; die Auswahl läuft dann kaskadiert.
  const [zuordnung, setZuordnung] = useState<Zuordnung>(() => ({
    kundeId: kundeVonProjekt(start.projektId || null)?.id ?? '',
    projektId: start.projektId,
    taetigkeit: start.taetigkeit,
    beschreibung: start.beschreibung,
  }))
  const { projektId, taetigkeit, beschreibung } = zuordnung
  const [speichert, setSpeichert] = useState(false)

  const veraendert =
    datum !== start.datum ||
    dauer.trim() !== start.dauer.trim() ||
    projektId !== start.projektId ||
    taetigkeit !== start.taetigkeit ||
    beschreibung.trim() !== start.beschreibung.trim()

  // Bei neuen Einträgen zählt eine ausgefüllte Dauer als Änderung.
  const speicherbar = eintrag ? veraendert : dauer.trim().length > 0

  // Hinweis auf unplausible Eingaben – blockiert nicht, macht aber aufmerksam.
  const geparst = parseDauerZuMinuten(dauer)
  const hinweis = geparst !== null && geparst > 0 ? pruefeBuchung(geparst, datum) : null

  async function speichern(e: FormEvent) {
    e.preventDefault()
    if (!session) return
    const minuten = parseDauerZuMinuten(dauer)
    if (minuten === null || minuten <= 0) {
      toast('Dauer bitte als "1:30" oder "1,5" angeben.', 'fehler')
      return
    }

    setSpeichert(true)
    const felder = {
      datum,
      dauer_minuten: minuten,
      projekt_id: projektId || null,
      beschreibung: beschreibung.trim() || null,
      taetigkeit: taetigkeit || null,
      stundensatz: satzVon(taetigkeit),
    }

    const { error } = eintrag
      ? await supabase.from('arbeitszeiten').update(felder).eq('id', eintrag.id)
      : await supabase
          .from('arbeitszeiten')
          .insert({ ...felder, gesellschafter_id: session.user.id })

    setSpeichert(false)
    if (error) {
      toast('Speichern fehlgeschlagen.', 'fehler')
      return
    }
    toast(eintrag ? 'Eintrag geändert.' : `${formatDauer(minuten)} erfasst.`)
    onGespeichert()
    onSchliessen()
  }

  async function loeschen() {
    if (!eintrag) return
    const ja = await bestaetigen({
      titel: 'Zeiteintrag löschen?',
      text: 'Der Eintrag verschwindet auch aus Übersicht und Abrechnung.',
      knopf: 'Löschen',
    })
    if (!ja) return
    await supabase.from('arbeitszeiten').delete().eq('id', eintrag.id)
    toast('Eintrag gelöscht.')
    onGespeichert()
    onSchliessen()
  }

  return (
    <Dialog
      titel={eintrag ? 'Eintrag bearbeiten' : 'Zeit erfassen'}
      onSchliessen={onSchliessen}
      onAbsenden={speichern}
      links={
        eintrag && (
          <button type="button" className="btn-ghost danger" onClick={loeschen}>
            Löschen
          </button>
        )
      }
      aktionen={
        <>
          <button type="button" className="btn-ghost" onClick={onSchliessen}>
            Abbrechen
          </button>
          <button
            className="btn-primary"
            type="submit"
            disabled={speichert || !speicherbar}
            title={!speicherbar ? 'Es wurde nichts geändert' : undefined}
          >
            {speichert ? 'Speichert…' : hinweis ? 'Trotzdem speichern' : 'Speichern'}
          </button>
        </>
      }
    >
      <div className="feld-reihe">
        <DatumFeld wert={datum} onChange={setDatum} />
        <DauerFeld wert={dauer} onChange={setDauer} schnellwahl autoFocus />
      </div>
      <ZuordnungFelder
        wert={zuordnung}
        onChange={(felder) => setZuordnung((alt) => ({ ...alt, ...felder }))}
      />
      {hinweis && <div className="hinweis-warnung">{hinweis}</div>}
    </Dialog>
  )
}
