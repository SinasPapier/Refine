import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  Building2,
  CalendarDays,
  Clock,
  Code2,
  Hash,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ReceiptText,
  Users,
  type LucideIcon,
} from 'lucide-react'
import Dialog from './components/Dialog'
import { Avatar, Logo } from './components/Bausteine'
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

interface NavEintrag {
  key: View
  label: string
  /** Kurzform für die Leiste am unteren Rand (Handy). */
  kurz?: string
  icon: LucideIcon
}

const NAV: { titel: string; eintraege: NavEintrag[] }[] = [
  {
    titel: 'Arbeit',
    eintraege: [
      { key: 'dashboard', label: 'Übersicht', icon: LayoutDashboard },
      { key: 'kalender', label: 'Kalender', icon: CalendarDays },
      { key: 'zeiten', label: 'Arbeitszeiten', kurz: 'Zeiten', icon: Clock },
      { key: 'team', label: 'Team', icon: Users },
    ],
  },
  {
    titel: 'Büro',
    eintraege: [
      { key: 'kunden', label: 'Kunden & Projekte', kurz: 'Kunden', icon: Building2 },
      { key: 'abrechnung', label: 'Abrechnung', icon: ReceiptText },
      { key: 'nummern', label: 'Nummern', icon: Hash },
      { key: 'zahlcode', label: 'Zahlcode', icon: QrCode },
    ],
  },
]

const CODING_NAV: (typeof NAV)[number] = {
  titel: 'Privat',
  eintraege: [{ key: 'coding', label: 'Coding & Lernen', icon: Code2 }],
}

/** Auf dem Handy direkt erreichbar; alles andere steht unter "Mehr". */
const LEISTE: View[] = ['dashboard', 'kalender', 'zeiten', 'kunden']

function NichtKonfiguriert() {
  return (
    <div className="login-wrap">
      <div className="card login-card">
        <Logo groesse={40} />
        <h1>Fast fertig</h1>
        <p>
          Die App ist noch nicht mit Supabase verbunden. Bitte hinterlege die
          Werte <code>VITE_SUPABASE_URL</code> und{' '}
          <code>VITE_SUPABASE_ANON_KEY</code>.
        </p>
      </div>
    </div>
  )
}

/**
 * Wechsel zwischen Firma und Coding in zwei Schritten: Erst verschwindet der
 * alte Inhalt, dann blendet der ganze Bildschirm in einem Zug um. Gleichzeitig
 * lägen alter und neuer Text kurz übereinander; einzelne Farbübergänge je
 * Element liefen auseinander. Browser ohne View Transitions wechseln sofort.
 */
async function ueberblenden(anwenden: () => void) {
  const dok = document as Document & {
    startViewTransition?: (f: () => void) => { ready: Promise<void> }
  }
  const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!dok.startViewTransition || ruhig) {
    anwenden()
    return
  }
  const ausblenden = document
    .querySelector('.content')
    ?.animate({ opacity: [1, 0] }, { duration: 110, easing: 'ease-out', fill: 'forwards' })
  await ausblenden?.finished.catch(() => {})
  // Wer schnell weiterklickt, bricht die Blende ab – das ist kein Fehler.
  dok
    .startViewTransition(() => {
      ausblenden?.cancel()
      anwenden()
    })
    .ready.catch(() => {})
}

function Startbild() {
  return (
    <div className="login-wrap" role="status" aria-label="Lädt">
      <span className="startbild">
        <Logo groesse={52} />
      </span>
    </div>
  )
}

export default function App() {
  const { session, laden } = useAuth()
  const { meinProfil, laden: profileLaden, nameVon, farbeVon } = useProfiles()
  const [view, setView] = useState<View>('dashboard')
  /** Der letzte Klick führte in den Coding-Bereich hinein oder heraus. */
  const [bereichswechsel, setBereichswechsel] = useState(false)
  /** Zählt Klicks: Nur der letzte gilt, auch wenn noch eine Blende läuft. */
  const klick = useRef(0)
  const [mehrOffen, setMehrOffen] = useState(false)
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
      ?.setAttribute('content', codingModus ? '#2a1a4d' : '#e3ebee')
  }, [codingModus])

  if (!isSupabaseConfigured) return <NichtKonfiguriert />
  if (laden) return <Startbild />
  if (!session) return <Login />
  if (profileLaden) return <Startbild />

  // Solange kein Anzeigename gesetzt ist, zuerst danach fragen.
  const nameFehlt = !meinProfil || !(meinProfil.name ?? '').trim()
  if (nameFehlt) return <Profil begruessung />

  const meineFarbe = farbeVon(session.user.id)
  const meinName = nameVon(session.user.id)
  const gruppen = codingFrei ? [...NAV, CODING_NAV] : NAV
  const alle = gruppen.flatMap((g) => g.eintraege)

  function oeffnen(ziel: View) {
    const wechsel = (ziel === 'coding') !== (view === 'coding')
    const nummer = ++klick.current
    const anwenden = () => {
      if (nummer !== klick.current) return
      flushSync(() => {
        setView(ziel)
        setMehrOffen(false)
        setBereichswechsel(wechsel)
      })
      // Jede Seite beginnt oben, sonst landet man mitten in der neuen Liste.
      window.scrollTo(0, 0)
    }
    if (wechsel) ueberblenden(anwenden)
    else anwenden()
  }

  function navKnopf(n: NavEintrag, mitIcon = false) {
    const aktiv = view === n.key
    return (
      <button
        key={n.key}
        className={aktiv ? 'nav-item active' : 'nav-item'}
        aria-current={aktiv ? 'page' : undefined}
        onClick={() => oeffnen(n.key)}
      >
        {mitIcon && <n.icon size={20} aria-hidden />}
        {n.label}
      </button>
    )
  }

  const profilKarte = (
    <div className="profil-karte">
      <button
        className={view === 'profil' ? 'profil-knopf active' : 'profil-knopf'}
        aria-current={view === 'profil' ? 'page' : undefined}
        onClick={() => oeffnen('profil')}
      >
        <Avatar name={meinName} farbe={meineFarbe} />
        <span className="profil-text">
          <strong>{meinName}</strong>
          <span className="muted small">Einstellungen</span>
        </span>
      </button>
      <button
        className="icon-knopf"
        onClick={() => supabase.auth.signOut()}
        title="Abmelden"
        aria-label="Abmelden"
      >
        <LogOut size={17} />
      </button>
    </div>
  )

  return (
    <div className={view === 'coding' ? 'app-shell coding-modus' : 'app-shell'}>
      <aside className="sidebar">
        <div className="brand">Agentur-App</div>
        <nav aria-label="Hauptnavigation">
          {gruppen.map((g) => (
            <div key={g.titel} className="nav-gruppe" role="group" aria-label={g.titel}>
              {g.eintraege.map((n) => navKnopf(n))}
            </div>
          ))}
        </nav>
        {profilKarte}
      </aside>

      <main className="content">
        {/* Im Coding-Bereich gibt es eine eigene Stoppuhr mit eigenen Projekten. */}
        {/* Bleibt geladen, damit sie beim Zurückwechseln sofort dasteht. */}
        <Timer
          versteckt={view === 'coding'}
          onGebucht={() => setDatenStand((n) => n + 1)}
          // Auf der Übersicht wird die Auftragstasche gelb. Andere Seiten bleiben
          // unberührt, dort könnte gerade ein Formular ausgefüllt sein.
          onGestartet={() => view === 'dashboard' && setDatenStand((n) => n + 1)}
        />

        <div key={`${view}-${datenStand}`} className={bereichswechsel ? 'seite bereich-ein' : 'seite'}>
          {view === 'dashboard' && <Dashboard onZeiten={() => oeffnen('zeiten')} />}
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

      {/* Handy: die wichtigsten Bereiche in Daumenreichweite. */}
      <nav className="tableiste" aria-label="Navigation">
        {LEISTE.map((key) => {
          const n = alle.find((x) => x.key === key)!
          return (
            <button
              key={key}
              className={view === key ? 'tab active' : 'tab'}
              aria-current={view === key ? 'page' : undefined}
              onClick={() => oeffnen(key)}
            >
              <n.icon size={21} aria-hidden />
              {n.kurz ?? n.label}
            </button>
          )
        })}
        <button
          className={LEISTE.includes(view) ? 'tab' : 'tab active'}
          onClick={() => setMehrOffen(true)}
          aria-haspopup="dialog"
        >
          <Menu size={21} aria-hidden />
          Mehr
        </button>
      </nav>

      {mehrOffen && (
        <Dialog titel="Mehr" onSchliessen={() => setMehrOffen(false)}>
          <nav className="mehr-liste" aria-label="Weitere Bereiche">
            {alle.filter((n) => !LEISTE.includes(n.key)).map((n) => navKnopf(n, true))}
          </nav>
          {profilKarte}
        </Dialog>
      )}
    </div>
  )
}
