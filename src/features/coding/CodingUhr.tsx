import { useEffect, useState } from 'react'
import type { CodingLaeuft, CodingProjekt } from '../../lib/types'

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
  onStart: (projektId: string | null) => void
  onStopp: () => void
  onProjekteVerwalten: () => void
}) {
  const [projektId, setProjektId] = useState('')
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
      <div className="timer-bar coding-uhr aktiv">
        <span className="timer-punkt" aria-hidden="true" />
        <span className="timer-uhr">{anzeige(sekunden)}</span>
        <span className="timer-info">{projekt ? projekt.name : 'ohne Projekt'}</span>
        <button className="btn-stop" onClick={onStopp}>
          ■ Stopp
        </button>
      </div>
    )
  }

  return (
    <div className="timer-bar coding-uhr">
      {aktive.length === 0 ? (
        <button className="btn-ghost coding-uhr-leer" onClick={onProjekteVerwalten}>
          + Projekte anlegen oder aus GitHub übernehmen
        </button>
      ) : (
        <select
          className="timer-projekt"
          value={projektId}
          onChange={(e) => setProjektId(e.target.value)}
          aria-label="Projekt"
        >
          <option value="">— Projekt wählen —</option>
          {aktive.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      )}
      <span className="timer-text" />
      <button className="btn-start" onClick={() => onStart(projektId || null)}>
        ▶ Coding starten
      </button>
    </div>
  )
}
