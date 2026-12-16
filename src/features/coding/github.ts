// Öffentliche Repositories eines GitHub-Kontos laden – ohne Anmeldung.
// Private Repositories liefert GitHub so nicht; die trägt man von Hand ein.

export interface GithubRepo {
  /** "besitzer/repo" */
  vollerName: string
  name: string
  beschreibung: string | null
  fork: boolean
}

/** GitHub-Benutzernamen und Organisationen: Buchstaben, Ziffern, Bindestrich. */
export function gueltigerGithubName(name: string): boolean {
  return /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(name)
}

export async function ladeGithubRepos(konto: string): Promise<GithubRepo[]> {
  const name = konto.trim()
  if (!gueltigerGithubName(name)) throw new Error('Ungültiger GitHub-Name.')

  const antwort = await fetch(
    `https://api.github.com/users/${encodeURIComponent(name)}/repos?per_page=100&sort=pushed`,
    { headers: { Accept: 'application/vnd.github+json' } },
  )
  if (antwort.status === 404) throw new Error(`GitHub-Konto "${name}" nicht gefunden.`)
  if (antwort.status === 403 || antwort.status === 429) {
    throw new Error('GitHub lässt gerade keine Abfragen zu. Bitte später erneut versuchen.')
  }
  if (!antwort.ok) throw new Error('GitHub ist gerade nicht erreichbar.')

  const daten = (await antwort.json()) as {
    full_name: string
    name: string
    description: string | null
    fork: boolean
  }[]
  return daten.map((r) => ({
    vollerName: r.full_name,
    name: r.name,
    beschreibung: r.description,
    fork: r.fork,
  }))
}
