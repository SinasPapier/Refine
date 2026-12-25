import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/** Offene Dialoge in Reihenfolge – Escape und Tab gelten nur dem obersten. */
const offene: symbol[] = []

const FOKUSSIERBAR =
  'a[href], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]'

/**
 * Gemeinsames Gerüst aller Dialoge: fester Kopf, fester Fuß, nur der Inhalt
 * scrollt – und auch der nur, wenn es nötig ist.
 *
 * Gerendert wird direkt in der App-Hülle statt an Ort und Stelle. So kann kein
 * umgebendes Element (Animation, transform, overflow) das Fenster vom
 * Bildschirm lösen, und die Farben des Coding-Bereichs gelten trotzdem.
 */
export default function Dialog({
  titel,
  onSchliessen,
  onAbsenden,
  breit = false,
  links,
  aktionen,
  children,
}: {
  titel: ReactNode
  onSchliessen: () => void
  /** Gesetzt: Der Dialog ist ein Formular, Enter sendet ab. */
  onAbsenden?: (e: FormEvent) => void
  breit?: boolean
  /** Linke Seite im Fuß, z. B. "Löschen". */
  links?: ReactNode
  /** Rechte Seite im Fuß: Abbrechen, Speichern … */
  aktionen?: ReactNode
  children: ReactNode
}) {
  const titelId = useId()
  const fenster = useRef<HTMLDivElement>(null)
  const schliessen = useRef(onSchliessen)
  schliessen.current = onSchliessen
  // Beim ersten Rendern gemerkt, also bevor autoFocus im Dialog greift.
  const [vorher] = useState(() => document.activeElement as HTMLElement | null)
  /** Nur schließen, wenn der Klick auch auf dem Hintergrund begann – sonst
   *  schlösse das Markieren von Text, das außerhalb endet, den Dialog. */
  const druckAufGrund = useRef(false)

  useEffect(() => {
    const kennung = Symbol('dialog')
    const panel = fenster.current
    offene.push(kennung)
    if (panel && !panel.contains(document.activeElement)) panel.focus()

    function taste(e: KeyboardEvent) {
      if (offene[offene.length - 1] !== kennung || e.defaultPrevented) return
      if (e.key === 'Escape') {
        e.preventDefault()
        schliessen.current()
        return
      }
      if (e.key !== 'Tab' || !panel) return
      const ziele = [...panel.querySelectorAll<HTMLElement>(FOKUSSIERBAR)].filter(
        (z) => z.offsetParent !== null,
      )
      if (ziele.length === 0) return
      const erstes = ziele[0]
      const letztes = ziele[ziele.length - 1]
      const aktiv = document.activeElement
      if (e.shiftKey && (aktiv === erstes || aktiv === panel || !panel.contains(aktiv))) {
        e.preventDefault()
        letztes.focus()
      } else if (!e.shiftKey && (aktiv === letztes || !panel.contains(aktiv))) {
        e.preventDefault()
        erstes.focus()
      }
    }

    document.addEventListener('keydown', taste)
    return () => {
      document.removeEventListener('keydown', taste)
      offene.splice(offene.indexOf(kennung), 1)
      // Erst nach dem Entfernen zurück zum auslösenden Knopf.
      queueMicrotask(() => {
        if (!panel?.isConnected) vorher?.focus?.()
      })
    }
  }, [vorher])

  const inhalt = (
    <>
      <div className="modal-kopf">
        <h2 id={titelId}>{titel}</h2>
        <button
          type="button"
          className="icon-knopf"
          onClick={onSchliessen}
          aria-label="Schließen"
        >
          <X size={18} />
        </button>
      </div>
      <div className="modal-inhalt">{children}</div>
      {(links || aktionen) && (
        <div className="modal-aktionen">
          {links && <div className="modal-links">{links}</div>}
          <div className="modal-rechts">{aktionen}</div>
        </div>
      )}
    </>
  )

  return createPortal(
    <div
      className="modal-hintergrund"
      onMouseDown={(e) => {
        druckAufGrund.current = e.target === e.currentTarget
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && druckAufGrund.current) onSchliessen()
      }}
    >
      <div
        ref={fenster}
        className={breit ? 'modal breit' : 'modal'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titelId}
        tabIndex={-1}
      >
        {onAbsenden ? (
          <form className="modal-form" onSubmit={onAbsenden}>
            {inhalt}
          </form>
        ) : (
          inhalt
        )}
      </div>
    </div>,
    document.querySelector('.app-shell') ?? document.body,
  )
}
