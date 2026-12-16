import { useState, type FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import type { CodingProjekt } from '../../lib/types'
import { useToast } from '../../components/Toast'
import { ladeGithubRepos, type GithubRepo } from './github'

/** Merkt sich das GitHub-Konto für den nächsten Import (nur auf diesem Gerät). */
const GITHUB_SPEICHER = 'coding-github-konto'

/** Eigene Coding-Projekte anlegen, umbenennen, archivieren – oder aus GitHub übernehmen. */
export default function ProjekteDialog({
  projekte,
  onSchliessen,
  onGeaendert,
}: {
  projekte: CodingProjekt[]
  onSchliessen: () => void
  onGeaendert: () => void
}) {
  const toast = useToast()
  const [neuerName, setNeuerName] = useState('')
  const [konto, setKonto] = useState(() => localStorage.getItem(GITHUB_SPEICHER) ?? '')
  const [repos, setRepos] = useState<GithubRepo[] | null>(null)
  const [auswahl, setAuswahl] = useState<Set<string>>(new Set())
  const [laedt, setLaedt] = useState(false)

  const namenKlein = new Set(projekte.map((p) => p.name.toLowerCase()))
  const vorhandeneRepos = new Set(projekte.map((p) => p.github_repo?.toLowerCase()))
  const neueRepos = (repos ?? []).filter(
    (r) => !vorhandeneRepos.has(r.vollerName.toLowerCase()),
  )

  async function anlegen(e: FormEvent) {
    e.preventDefault()
    const name = neuerName.trim()
    if (!name) return
    if (namenKlein.has(name.toLowerCase())) {
      toast('Ein Projekt mit diesem Namen gibt es schon.', 'fehler')
      return
    }
    const { error } = await supabase.from('coding_projekte').insert({ name })
    if (error) {
      toast('Projekt konnte nicht angelegt werden.', 'fehler')
      return
    }
    setNeuerName('')
    onGeaendert()
  }

  async function umbenennen(p: CodingProjekt) {
    const name = prompt('Neuer Name für das Projekt:', p.name)?.trim()
    if (!name || name === p.name) return
    if (name.toLowerCase() !== p.name.toLowerCase() && namenKlein.has(name.toLowerCase())) {
      toast('Ein Projekt mit diesem Namen gibt es schon.', 'fehler')
      return
    }
    const { error } = await supabase.from('coding_projekte').update({ name }).eq('id', p.id)
    if (error) toast('Umbenennen fehlgeschlagen.', 'fehler')
    onGeaendert()
  }

  async function archivieren(p: CodingProjekt, archiviert: boolean) {
    const { error } = await supabase
      .from('coding_projekte')
      .update({ archiviert })
      .eq('id', p.id)
    if (error) toast('Ändern fehlgeschlagen.', 'fehler')
    onGeaendert()
  }

  async function reposLaden(e: FormEvent) {
    e.preventDefault()
    setLaedt(true)
    try {
      const geladen = await ladeGithubRepos(konto)
      localStorage.setItem(GITHUB_SPEICHER, konto.trim())
      setRepos(geladen)
      // Eigene Repos vorauswählen, Forks nicht.
      setAuswahl(
        new Set(
          geladen
            .filter((r) => !r.fork && !vorhandeneRepos.has(r.vollerName.toLowerCase()))
            .map((r) => r.vollerName),
        ),
      )
    } catch (fehler) {
      toast((fehler as Error).message, 'fehler')
    } finally {
      setLaedt(false)
    }
  }

  function umschalten(vollerName: string) {
    setAuswahl((alt) => {
      const neu = new Set(alt)
      if (neu.has(vollerName)) neu.delete(vollerName)
      else neu.add(vollerName)
      return neu
    })
  }

  async function uebernehmen() {
    const belegt = new Set(namenKlein)
    const zeilen: { name: string; github_repo: string }[] = []
    for (const r of neueRepos) {
      if (!auswahl.has(r.vollerName)) continue
      // Gleicher Name schon vorhanden (z. B. von Hand angelegt): mit Besitzer
      // eindeutig machen, statt am Namensschutz der Datenbank zu scheitern.
      const name = belegt.has(r.name.toLowerCase()) ? r.vollerName : r.name
      if (belegt.has(name.toLowerCase())) continue
      belegt.add(name.toLowerCase())
      zeilen.push({ name, github_repo: r.vollerName })
    }
    if (zeilen.length === 0) return
    const { error } = await supabase.from('coding_projekte').insert(zeilen)
    if (error) {
      toast('Übernehmen fehlgeschlagen.', 'fehler')
      return
    }
    toast(zeilen.length === 1 ? '1 Projekt übernommen.' : `${zeilen.length} Projekte übernommen.`)
    setRepos(null)
    onGeaendert()
  }

  const aktive = projekte.filter((p) => !p.archiviert)
  const archivierte = projekte.filter((p) => p.archiviert)

  return (
    <div className="modal-hintergrund" onClick={onSchliessen}>
      <div className="modal breit" onClick={(e) => e.stopPropagation()}>
        <h2>Projekte & Themen</h2>

        <form className="inline-form" onSubmit={anlegen}>
          <input
            value={neuerName}
            onChange={(e) => setNeuerName(e.target.value)}
            placeholder="Projekt oder Thema, z. B. Refine oder Datenbanken"
            maxLength={100}
          />
          <button className="btn-primary" type="submit" disabled={!neuerName.trim()}>
            Anlegen
          </button>
        </form>

        {aktive.length === 0 ? (
          <p className="muted">Noch keine Projekte oder Themen.</p>
        ) : (
          <ul className="coding-projekte">
            {aktive.map((p) => (
              <ProjektZeile
                key={p.id}
                projekt={p}
                onUmbenennen={() => umbenennen(p)}
                onArchiv={() => archivieren(p, true)}
                archivText="Archivieren"
              />
            ))}
          </ul>
        )}

        {archivierte.length > 0 && (
          <details>
            <summary className="muted small">Archiviert ({archivierte.length})</summary>
            <ul className="coding-projekte">
              {archivierte.map((p) => (
                <ProjektZeile
                  key={p.id}
                  projekt={p}
                  onUmbenennen={() => umbenennen(p)}
                  onArchiv={() => archivieren(p, false)}
                  archivText="Wiederherstellen"
                />
              ))}
            </ul>
          </details>
        )}

        <hr className="trenner" />

        <h3>Aus GitHub übernehmen</h3>
        <p className="muted small">
          Lädt die öffentlichen Repositories eines Kontos oder einer Organisation.
          Private Repositories bitte oben von Hand anlegen.
        </p>
        <form className="inline-form" onSubmit={reposLaden}>
          <input
            value={konto}
            onChange={(e) => setKonto(e.target.value)}
            placeholder="GitHub-Name"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <button className="btn-ghost" type="submit" disabled={laedt || !konto.trim()}>
            {laedt ? 'Lädt…' : 'Repos laden'}
          </button>
        </form>

        {repos &&
          (neueRepos.length === 0 ? (
            <p className="muted small">Alle öffentlichen Repositories sind schon übernommen.</p>
          ) : (
            <>
              <ul className="coding-repos">
                {neueRepos.map((r) => (
                  <li key={r.vollerName}>
                    <label className="checkbox-inline">
                      <input
                        type="checkbox"
                        checked={auswahl.has(r.vollerName)}
                        onChange={() => umschalten(r.vollerName)}
                      />
                      <span>
                        <strong>{r.name}</strong>
                        {r.fork && <span className="muted small"> · Fork</span>}
                        {r.beschreibung && (
                          <span className="muted small"> – {r.beschreibung}</span>
                        )}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <button
                className="btn-primary"
                onClick={uebernehmen}
                disabled={auswahl.size === 0}
              >
                {auswahl.size === 1 ? '1 Projekt übernehmen' : `${auswahl.size} Projekte übernehmen`}
              </button>
            </>
          ))}

        <div className="modal-aktionen">
          <span />
          <button className="btn-ghost" onClick={onSchliessen}>
            Schließen
          </button>
        </div>
      </div>
    </div>
  )
}

function ProjektZeile({
  projekt,
  onUmbenennen,
  onArchiv,
  archivText,
}: {
  projekt: CodingProjekt
  onUmbenennen: () => void
  onArchiv: () => void
  archivText: string
}) {
  return (
    <li>
      <span className="coding-projekt-name">
        {projekt.name}
        {projekt.github_repo && (
          <a
            className="muted small"
            href={`https://github.com/${projekt.github_repo}`}
            target="_blank"
            rel="noreferrer"
          >
            {' '}
            · GitHub
          </a>
        )}
      </span>
      <span className="aktionen">
        <button className="btn-ghost small" onClick={onUmbenennen}>
          Umbenennen
        </button>
        <button className="btn-ghost small" onClick={onArchiv}>
          {archivText}
        </button>
      </span>
    </li>
  )
}
