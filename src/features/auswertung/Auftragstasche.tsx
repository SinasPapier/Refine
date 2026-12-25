import { useState } from 'react'
import type { Position } from '../../lib/types'
import { POSITION_STATUS } from '../../lib/types'
import { formatDauer, formatZeitstempel } from '../../lib/format'
import { projektNummer } from '../kunden/ProjekteDialog'
import { fristText, type Auftrag } from './auftraege'

const KURZ = 5

/**
 * Ein laufendes Projekt als Auftragstasche: Reiter mit der Projektnummer,
 * farbiger Deckel (rosa = überfällig, gelb = Uhr läuft, sonst blau), darin
 * Frist, Positionen und was bisher gebucht ist.
 */
export default function Auftragstasche({
  auftrag,
  heute,
  geladen,
  nameVon,
  restSekunden,
  onStatus,
  onOeffnen,
}: {
  auftrag: Auftrag
  heute: string
  geladen: boolean
  nameVon: (id: string | null) => string
  /** Sekunden, bis eine eben erledigte Position verschwindet; null = bleibt. */
  restSekunden: (id: string) => number | null
  onStatus: (position: Position) => void
  onOeffnen: () => void
}) {
  const [alle, setAlle] = useState(false)
  const { projekt, kunde, positionen, termine, laeuftBei, minuten, betrag } = auftrag
  const farbe = auftrag.ueberfaellig ? 'rosa' : laeuftBei.length > 0 ? 'gelb' : 'blau'

  const sichtbar = positionen.filter(
    (p) => p.status !== 'erledigt' || restSekunden(p.id) !== null,
  )
  const gezeigt = alle ? sichtbar : sichtbar.slice(0, KURZ)
  const fertig = positionen.filter((p) => p.status === 'erledigt').length
  const [frist, ...weitere] = termine

  return (
    <article className={`tasche ${farbe}`}>
      <div className="tasche-reiter">
        {projektNummer(kunde, projekt) ?? 'Ohne Nummer'}
      </div>
      <header className="tasche-deckel">
        <h2>
          <button type="button" onClick={onOeffnen} title="Positionen bearbeiten">
            {projekt.name}
          </button>
        </h2>
        <p>{kunde.name}</p>
        {laeuftBei.length > 0 && (
          <p className="tasche-laeuft">
            {laeuftBei.map((id) => nameVon(id)).join(' und ')}{' '}
            {laeuftBei.length === 1 ? 'arbeitet' : 'arbeiten'} gerade daran
          </p>
        )}
      </header>

      <div className="tasche-blatt">
        {frist ? (
          <p className="tasche-frist">
            <span>{frist.titel}</span>
            <strong>{fristText(frist.datum, heute)}</strong>
          </p>
        ) : (
          geladen && <p className="tasche-frist leer-text">Keine Deadline</p>
        )}
        {weitere.length > 0 && (
          <p className="tasche-weitere">
            {weitere.length === 1
              ? `Danach: ${weitere[0].titel}`
              : `Danach noch ${weitere.length} Deadlines`}
          </p>
        )}

        <ul>
          {gezeigt.map((p) => {
            const rest = restSekunden(p.id)
            const person =
              p.status !== 'offen' && p.status_von ? nameVon(p.status_von) : null
            return (
              <li key={p.id}>
                <button
                  type="button"
                  className={`tasche-position ${p.status}`}
                  onClick={() => onStatus(p)}
                  title={
                    person && p.status_am
                      ? `${POSITION_STATUS[p.status]}, ${person}, ${formatZeitstempel(p.status_am)}`
                      : 'Status weiterschalten'
                  }
                >
                  <i aria-hidden />
                  <span>{p.bezeichnung}</span>
                  <small>
                    {rest !== null
                      ? `weg in ${rest} s`
                      : (person?.split(' ')[0] ?? POSITION_STATUS[p.status])}
                  </small>
                  {person && (
                    <span className="nur-vorlesen">{POSITION_STATUS[p.status]}</span>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
        {sichtbar.length > KURZ && (
          <button type="button" className="link-knopf" onClick={() => setAlle(!alle)}>
            {alle ? 'Weniger zeigen' : `Alle ${sichtbar.length} zeigen`}
          </button>
        )}
        {geladen && positionen.length === 0 && (
          <button type="button" className="link-knopf" onClick={onOeffnen}>
            Positionen anlegen
          </button>
        )}
        {fertig > 0 && (
          <p className="tasche-weitere">
            {fertig} von {positionen.length} erledigt
          </p>
        )}

        <p className="tasche-summe">
          <span>{geladen ? formatDauer(minuten) : '–'}</span>
          <span>{geladen ? euro(betrag) : '–'}</span>
        </p>
      </div>
    </article>
  )
}

export function euro(betrag: number): string {
  return betrag.toLocaleString('de-DE', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  })
}
