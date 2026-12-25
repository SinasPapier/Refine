import { heuteIso, isoDatum, tagePlus } from '../../lib/datum'
import { useStammdaten } from '../stammdaten/StammdatenProvider'

const SCHNELLWAHL = ['0:15', '0:30', '1:00', '2:00']

/** Datumsfeld mit Abkürzung für die beiden häufigsten Tage. */
export function DatumFeld({
  wert,
  onChange,
  max,
  schnellwahl = true,
}: {
  wert: string
  onChange: (iso: string) => void
  max?: string
  schnellwahl?: boolean
}) {
  const tage = [
    { text: 'Heute', iso: heuteIso() },
    { text: 'Gestern', iso: isoDatum(tagePlus(new Date(), -1)) },
  ]
  return (
    <div className="feld">
      <label>
        Datum
        <input
          type="date"
          value={wert}
          max={max}
          onChange={(e) => onChange(e.target.value)}
          required
        />
      </label>
      {schnellwahl && (
        <Chips
          name="Datum"
          werte={tage.map((t) => ({ text: t.text, wert: t.iso }))}
          aktiv={wert}
          onChange={onChange}
        />
      )}
    </div>
  )
}

/** Dauer als Freitext ("1:30", "1,5"), optional mit Schnellwahl. */
export function DauerFeld({
  wert,
  onChange,
  schnellwahl = false,
  autoFocus = false,
}: {
  wert: string
  onChange: (dauer: string) => void
  schnellwahl?: boolean
  autoFocus?: boolean
}) {
  return (
    <div className="feld">
      <label>
        Dauer
        <input
          value={wert}
          onChange={(e) => onChange(e.target.value)}
          placeholder="1:30 oder 1,5"
          autoFocus={autoFocus}
          required
        />
      </label>
      {schnellwahl && (
        <Chips
          name="Dauer"
          werte={SCHNELLWAHL.map((d) => ({ text: d, wert: d }))}
          aktiv={wert.trim()}
          onChange={onChange}
        />
      )}
    </div>
  )
}

function Chips({
  name,
  werte,
  aktiv,
  onChange,
}: {
  name: string
  werte: { text: string; wert: string }[]
  aktiv: string
  onChange: (wert: string) => void
}) {
  return (
    <div className="chips" role="group" aria-label={`${name}: Schnellwahl`}>
      {werte.map((w) => (
        <button
          key={w.text}
          type="button"
          className={aktiv === w.wert ? 'chip aktiv' : 'chip'}
          aria-pressed={aktiv === w.wert}
          onClick={() => onChange(w.wert)}
        >
          {w.text}
        </button>
      ))}
    </div>
  )
}

export interface Zuordnung {
  kundeId: string
  projektId: string
  taetigkeit: string
  beschreibung: string
}

/**
 * Kunde → Projekt → Tätigkeit → Beschreibung. Gemeinsam genutzt vom
 * Nachtragen und vom Stoppen der Uhr, damit beide gleich funktionieren.
 */
export function ZuordnungFelder({
  wert,
  onChange,
}: {
  wert: Zuordnung
  onChange: (felder: Partial<Zuordnung>) => void
}) {
  const { aktiveKunden, projekteVonKunde, projektLabel, saetze, istInternesProjekt } =
    useStammdaten()
  const { kundeId, projektId, taetigkeit, beschreibung } = wert

  const projekteDesKunden = kundeId ? projekteVonKunde(kundeId) : []
  // Ein bereits archiviertes Projekt soll beim Bearbeiten sichtbar bleiben.
  const projektFehlt =
    projektId !== '' && !projekteDesKunden.some((p) => p.id === projektId)

  return (
    <>
      <div className="feld-reihe">
        <label>
          Kunde
          <select
            value={kundeId}
            onChange={(e) => {
              const neu = e.target.value
              onChange({
                kundeId: neu,
                projektId: '',
                ...(aktiveKunden.find((k) => k.id === neu)?.intern && {
                  taetigkeit: 'intern',
                }),
              })
            }}
          >
            <option value="">Ohne Kunde</option>
            {aktiveKunden.map((k) => (
              <option key={k.id} value={k.id}>
                {k.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          Projekt
          <select
            value={projektId}
            onChange={(e) => {
              const neu = e.target.value
              onChange({
                projektId: neu,
                ...(istInternesProjekt(neu) && { taetigkeit: 'intern' }),
              })
            }}
            disabled={!kundeId}
          >
            <option value="">Ohne Projekt</option>
            {projektFehlt && (
              <option value={projektId}>{projektLabel(projektId)} (archiviert)</option>
            )}
            {projekteDesKunden.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label>
        Tätigkeit
        <select
          value={taetigkeit}
          onChange={(e) => onChange({ taetigkeit: e.target.value })}
        >
          <option value="">Nicht zugeordnet</option>
          {saetze.map((s) => (
            <option key={s.schluessel} value={s.schluessel}>
              {s.bezeichnung} · {s.satz} €/Std
            </option>
          ))}
        </select>
      </label>

      <label>
        Beschreibung
        <input
          value={beschreibung}
          onChange={(e) => onChange({ beschreibung: e.target.value })}
          placeholder="Woran wurde gearbeitet?"
        />
      </label>
    </>
  )
}
