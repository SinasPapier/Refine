import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import Dialog from './Dialog'

interface Frage {
  titel: string
  text?: ReactNode
  /** Beschriftung des bestätigenden Knopfs, z. B. "Löschen". */
  knopf: string
}

type Fragen = (frage: Frage) => Promise<boolean>

const BestaetigungContext = createContext<Fragen>(async () => false)

/** Ersetzt das graue confirm() des Browsers: `if (!(await bestaetigen({…}))) return` */
export function useBestaetigung() {
  return useContext(BestaetigungContext)
}

export function BestaetigungProvider({ children }: { children: ReactNode }) {
  const [offen, setOffen] = useState<(Frage & { antwort: (ja: boolean) => void }) | null>(
    null,
  )

  const fragen = useCallback<Fragen>(
    (frage) => new Promise((antwort) => setOffen({ ...frage, antwort })),
    [],
  )

  function antworten(ja: boolean) {
    offen?.antwort(ja)
    setOffen(null)
  }

  return (
    <BestaetigungContext.Provider value={fragen}>
      {children}
      {offen && (
        <Dialog
          titel={offen.titel}
          onSchliessen={() => antworten(false)}
          aktionen={
            <>
              <button className="btn-ghost" onClick={() => antworten(false)}>
                Abbrechen
              </button>
              <button className="btn-danger" onClick={() => antworten(true)} autoFocus>
                {offen.knopf}
              </button>
            </>
          }
        >
          {offen.text && <p className="muted">{offen.text}</p>}
        </Dialog>
      )}
    </BestaetigungContext.Provider>
  )
}
