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
      <rect width="512" height="512" rx="96" />
      <path
        d="M96 176v-40a20 20 0 0 1 20-20h112a20 20 0 0 1 20 20v40h148a20 20 0 0 1 20 20v180a20 20 0 0 1-20 20H116a20 20 0 0 1-20-20z"
        fill="#ffd23d"
      />
      <g fill="none" stroke="#0c2b3a" strokeWidth="24" strokeLinecap="round">
        <circle cx="256" cy="286" r="72" />
        <path d="M256 242v46l32 20" strokeLinejoin="round" />
      </g>
    </svg>
  )
}
