import { useEffect, useState } from 'react'
import { Play, Square } from 'lucide-react'
import type { CodingLaeuft, CodingProjekt, SessionArt } from '../../lib/types'
import ArtIcon from './ArtIcon'
import { ARTEN } from './auswertung'

function anzeige(sekunden: number): string {
  const zwei = (n: number) => String(n).padStart(2, '0')
  return `${zwei(Math.floor(sekunden / 3600))}:${zwei(Math.floor((sekunden % 3600) / 60))}:${zwei(sekunden % 60)}`
}

/**
 * Stoppuhr-Leiste des Coding-Bereichs. Ersetzt dort die Arbeitszeit-Uhr:
 * Statt Kunde und Projekt wählt man eines der eigenen Coding-Projekte.
 */
export default function CodingUhr({
  laeuft,
  projekte,
  onStart,
  onStopp,
  onProjekteVerwalten,
}: {
  laeuft: CodingLaeuft | null
  projekte: CodingProjekt[]
  onStart: (projektId: string | null, art: SessionArt) => void
  onStopp: () => void
  onProjekteVerwalten: () => void
}) {
  const [projektId, setProjektId] = useState('')
  const [art, setArt] = useState<SessionArt>('praxis')
  const [jetzt, setJetzt] = useState(() => Date.now())

  useEffect(() => {
    if (!laeuft) return
    setJetzt(Date.now())
    const takt = window.setInterval(() => setJetzt(Date.now()), 1000)
    return () => window.clearInterval(takt)
  }, [laeuft])

  const aktive = projekte.filter((p) => !p.archiviert)

  if (laeuft) {
    const sekunden = Math.max(
      0,
      Math.floor((jetzt - new Date(laeuft.gestartet_am).getTime()) / 1000),
    )
    const projekt = projekte.find((p) => p.id === laeuft.projekt_id)
    return (
      <div className={`timer-bar coding-uhr aktiv art-${laeuft.art}`}>
        <span className="timer-punkt" aria-hidden="true" />
        <span className={`art-marke art-${laeuft.art}`}>
          <ArtIcon art={laeuft.art} groesse={15} /> {ARTEN[laeuft.art].label}
        </span>
        <span className="timer-uhr">{anzeige(sekunden)}</span>
        <span className="timer-info">{projekt ? projekt.name : 'ohne Projekt'}</span>
        <button className="btn-stop" onClick={onStopp}>
          <Square size={14} fill="currentColor" aria-hidden /> Stopp
        </button>
      </div>
    )
  }

  return (
    <div className="timer-bar coding-uhr">
      <ArtWahl wert={art} onChange={setArt} />
      {aktive.length === 0 ? (
        <button className="btn-ghost coding-uhr-leer" onClick={onProjekteVerwalten}>
          Projekte anlegen oder aus GitHub übernehmen
        </button>
      ) : (
        <select
          className="timer-projekt"
          value={projektId}
          onChange={(e) => setProjektId(e.target.value)}
          aria-label="Projekt"
        >
          <option value="">Projekt oder Thema</option>
          {aktive.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      <span className="timer-text" />
      <button
        className={`btn-start art-${art}`}
        onClick={() => onStart(projektId || null, art)}
      >
        <Play size={15} fill="currentColor" aria-hidden />{' '}
        {art === 'praxis' ? 'Coding starten' : 'Lernen starten'}
      </button>
    </div>
  )
}

/** Umschalter Praxis / Theorie – auch im Session-Dialog verwendet. */
export function ArtWahl({
  wert,
  onChange,
}: {
  wert: SessionArt
  onChange: (art: SessionArt) => void
}) {
  return (
    <div className="art-wahl" role="radiogroup" aria-label="Art der Session">
      {(Object.keys(ARTEN) as SessionArt[]).map((a) => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={wert === a}
          className={wert === a ? `art-knopf aktiv art-${a}` : `art-knopf art-${a}`}
          onClick={() => onChange(a)}
          title={ARTEN[a].beschreibung}
        >
          <ArtIcon art={a} /> {ARTEN[a].label}
        </button>
      ))}
    </div>
  )
}
