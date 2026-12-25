import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import { useAuth } from './features/auth/useAuth'
import { useProfiles } from './features/profile/ProfileProvider'
import Login from './features/auth/Login'
import Profil from './features/profile/Profil'
import Timer from './features/timer/Timer'
import Dashboard from './features/auswertung/Dashboard'
import Kalender from './features/kalender/Kalender'
import Zeiten from './features/zeiten/Zeiten'
import Kunden from './features/kunden/Kunden'
import Team from './features/team/Team'
import Nummern from './features/nummern/Nummern'
import Abrechnung from './features/abrechnung/Abrechnung'
import Zahlcode from './features/zahlcode/Zahlcode'
import Coding from './features/coding/Coding'

type View =
  | 'dashboard'
  | 'kalender'
  | 'zeiten'
  | 'kunden'
  | 'team'
  | 'nummern'
  | 'abrechnung'
  | 'zahlcode'
  | 'coding'
  | 'profil'

const NAV: { key: View; label: string; icon: string }[] = [
  { key: 'dashboard', label: 'Übersicht', icon: '📊' },
  { key: 'kalender', label: 'Kalender', icon: '🗓️' },
  { key: 'zeiten', label: 'Arbeitszeiten', icon: '⏱️' },
  { key: 'kunden', label: 'Kunden & Projekte', icon: '🏢' },
  { key: 'team', label: 'Team', icon: '👥' },
  { key: 'nummern', label: 'Nummern', icon: '🔢' },
  { key: 'abrechnung', label: 'Abrechnung', icon: '🧾' },
  { key: 'zahlcode', label: 'Zahlcode', icon: '💳' },
]

const CODING_NAV: { key: View; label: string; icon: string }[] = [
  { key: 'coding', label: 'Coding & Lernen', icon: '💻' },
]

function NichtKonfiguriert() {
  return (
    <div className="login-wrap">
      <div className="card login-card">
        <h1>Fast fertig 🙂</h1>
        <p>
          Die App ist noch nicht mit Supabase verbunden. Bitte hinterlege die
          Werte <code>VITE_SUPABASE_URL</code> und{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  const { session, laden } = useAuth()
  const { meinProfil, laden: profileLaden, nameVon, farbeVon } = useProfiles()
  const [view, setView] = useState<View>('dashboard')
  // Erzwingt ein Neuladen der Listen, wenn die Stoppuhr einen Eintrag anlegt.
  const [datenStand, setDatenStand] = useState(0)
  // Der private Coding-Bereich erscheint nur für freigeschaltete Konten.
  // Die Datenbank liefert die Freigabe ausschließlich an die Person selbst.
  const [codingFrei, setCodingFrei] = useState(false)
  const nutzerId = session?.user.id

  useEffect(() => {
    setCodingFrei(false)
    if (!nutzerId) return
    let aktiv = true
    supabase
      .from('coding_freigabe')
      .select('nutzer_id')
      .eq('nutzer_id', nutzerId)
      .maybeSingle()
      .then(({ data }) => {
        if (aktiv) setCodingFrei(!!data)
      })
    return () => {
      aktiv = false
    }
  }, [nutzerId])

  // Browserleiste in der Farbe des Seitengrunds, damit oben keine Kante bleibt.
  const codingModus = !!session && view === 'coding'
  useEffect(() => {
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', codingModus ? '#0c0a18' : '#f4f5f7')
  }, [codingModus])

  if (!isSupabaseConfigured) return <NichtKonfiguriert />
  if (laden) return <div className="center-hint">Lädt…</div>
  if (!session) return <Login />
  if (profileLaden) return <div className="center-hint">Lädt…</div>

  // Solange kein Anzeigename gesetzt ist, zuerst danach fragen.
  const nameFehlt = !meinProfil || !(meinProfil.name ?? '').trim()
  if (nameFehlt) return <Profil begruessung />

  const meineFarbe = farbeVon(session.user.id)

  return (
    <div className={view === 'coding' ? 'app-shell coding-modus' : 'app-shell'}>
      <aside className="sidebar">
        <div className="brand">Agentur-App</div>
        <nav>
          {[...NAV, ...(codingFrei ? CODING_NAV : [])].map((n) => (
            <button
              key={n.key}
              className={view === n.key ? 'nav-item active' : 'nav-item'}
              onClick={() => setView(n.key)}
            >
              <span className="nav-icon">{n.icon}</span>
              {n.label}
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <button
            className={view === 'profil' ? 'nav-item active' : 'nav-item'}
            onClick={() => setView('profil')}
          >
            <span className="punkt" style={{ background: meineFarbe }} />
            {nameVon(session.user.id)}
          </button>
          <button className="btn-ghost" onClick={() => supabase.auth.signOut()}>
            Abmelden
          </button>
        </div>
      </aside>

      <main className="content">
        {/* Im Coding-Bereich gibt es eine eigene Stoppuhr mit eigenen Projekten. */}
        {view !== 'coding' && <Timer onGebucht={() => setDatenStand((n) => n + 1)} />}

        <div key={`${view}-${datenStand}`}>
          {view === 'dashboard' && <Dashboard />}
          {view === 'kalender' && <Kalender />}
          {view === 'zeiten' && <Zeiten />}
          {view === 'kunden' && <Kunden />}
          {view === 'team' && <Team />}
          {view === 'nummern' && <Nummern />}
          {view === 'abrechnung' && <Abrechnung />}
          {view === 'zahlcode' && <Zahlcode />}
          {view === 'coding' && codingFrei && <Coding />}
          {view === 'profil' && <Profil />}
        </div>
      </main>
    </div>
  )
}
