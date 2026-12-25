import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

/** Einheitlicher Kopf jeder Seite: Titel, kurze Erklärung, Hauptaktion. */
export function SeitenKopf({
  titel,
  text,
  aktion,
}: {
  titel: string
  text?: ReactNode
  aktion?: ReactNode
}) {
  return (
    <header className="seiten-kopf">
      <div>
        <h1>{titel}</h1>
        {text && <p className="muted">{text}</p>}
      </div>
      {aktion}
    </header>
  )
}

/** Platzhalter, solange Daten unterwegs sind. */
export function Laedt({ zeilen = 4 }: { zeilen?: number }) {
  return (
    <div className="skelett" role="status" aria-label="Lädt">
      {Array.from({ length: zeilen }, (_, i) => (
        <span key={i} className="skelett-zeile" />
      ))}
    </div>
  )
}

/** Leere Liste: sagt, was hier stünde und wie es dorthin kommt. */
export function Leer({
  icon: Icon,
  titel,
  children,
}: {
  icon: LucideIcon
  titel: string
  children?: ReactNode
}) {
  return (
    <div className="leer">
      <span className="leer-icon" aria-hidden>
        <Icon size={20} />
      </span>
      <strong>{titel}</strong>
      {children && <p className="muted small">{children}</p>}
    </div>
  )
}

/** Initialen in der Profilfarbe der Person. */
export function Avatar({ name, farbe }: { name: string; farbe: string }) {
  const initialen = name
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((t) => t[0].toUpperCase())
    .join('')
  return (
    <span className="avatar" style={{ background: farbe }} aria-hidden>
      {initialen || '?'}
    </span>
  )
}

/** Symbol-Knopf für wiederkehrende Aktionen in Listen und Tabellen. */
export function IconKnopf({
  icon: Icon,
  text,
  onClick,
  gefahr = false,
}: {
  icon: LucideIcon
  /** Erscheint beim Darüberfahren und wird vorgelesen. */
  text: string
  onClick: () => void
  gefahr?: boolean
}) {
  return (
    <button
      type="button"
      className={gefahr ? 'icon-knopf gefahr' : 'icon-knopf'}
      onClick={onClick}
      title={text}
      aria-label={text}
    >
      <Icon size={17} />
    </button>
  )
}

/** Das App-Symbol als kleine Marke. */
export function Logo({ groesse = 28 }: { groesse?: number }) {
  return (
    <svg
      className="logo"
      viewBox="0 0 512 512"
      width={groesse}
      height={groesse}
      aria-hidden
    >
      <rect width="512" height="512" rx="128" />
      <g
        fill="none"
        stroke="#fff"
        strokeWidth="34"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="256" cy="280" r="128" />
        <path d="M256 206v78l52 32M224 112h64" />
      </g>
    </svg>
  )
}
