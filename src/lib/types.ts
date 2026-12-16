// Zentrale Typdefinitionen, passend zum Datenbankschema (supabase/schema.sql).

export interface Profile {
  id: string
  name: string
  email: string | null
  farbe: string | null
  status_text: string | null
  status_gesetzt_am: string | null
  ist_admin: boolean
  created_at: string
}

export interface Kunde {
  id: string
  kundennummer: string | null
  name: string
  ansprechpartner: string | null
  email: string | null
  telefon: string | null
  adresse: string | null
  notiz: string | null
  intern: boolean
  archiviert: boolean
  created_at: string
}

export interface Projekt {
  id: string
  kunde_id: string | null
  name: string
  beschreibung: string | null
  status: string
  archiviert: boolean
  /** Beginn des Leistungszeitraums – nur Administratoren dürfen ihn ändern. */
  angelegt_am: string
  /** Ende des Leistungszeitraums, wird beim Abschließen gesetzt. */
  erledigt_am: string | null
  /** Laufende Nummer je Kunde; die Anzeige entsteht aus der Kundennummer. */
  lfd_nummer: number | null
  /** Gesetzt heißt: im Papierkorb. Die Zeile bleibt, damit gebuchte Zeiten
   *  ihre Zuordnung behalten und das Zurückholen ein update bleibt. */
  geloescht_am: string | null
  geloescht_von: string | null
  created_at: string
}

/** Bestandteil eines Projekts, z. B. Visitenkarten oder Beachflag. */
export type PositionStatus = 'offen' | 'in_arbeit' | 'erledigt'

export interface Position {
  id: string
  projekt_id: string
  bezeichnung: string
  status: PositionStatus
  sortierung: number
  erledigt_am: string | null
  /** Wer zuletzt umgeschaltet hat – von der Datenbank gesetzt, nicht von der App. */
  status_von: string | null
  status_am: string | null
  created_at: string
}

/** Notiz am Projekt. Wird in der Farbe ihres Verfassers angezeigt. */
export interface ProjektNotiz {
  id: string
  projekt_id: string
  autor_id: string
  text: string
  created_at: string
  geaendert_am: string | null
}

export const POSITION_STATUS: Record<PositionStatus, string> = {
  offen: 'offen',
  in_arbeit: 'in Arbeit',
  erledigt: 'erledigt',
}

/** Ein Klick schaltet weiter. Gemeinsam genutzt von Projektdialog und
 *  Übersicht, damit die Reihenfolge überall dieselbe ist. */
export const NAECHSTER_STATUS: Record<PositionStatus, PositionStatus> = {
  offen: 'in_arbeit',
  in_arbeit: 'erledigt',
  erledigt: 'offen',
}

export interface Arbeitszeit {
  id: string
  gesellschafter_id: string
  projekt_id: string | null
  datum: string
  dauer_minuten: number
  beschreibung: string | null
  start_zeit: string | null
  end_zeit: string | null
  /** Schlüssel des Stundensatzes, z. B. "beratung". */
  taetigkeit: string | null
  /** Satz zum Zeitpunkt der Buchung – bewusst kopiert, nicht nachgeschlagen. */
  stundensatz: number | null
  created_at: string
}

/** Laufende Stoppuhr – pro Person höchstens eine. */
export interface LaufendeZeit {
  gesellschafter_id: string
  projekt_id: string | null
  beschreibung: string | null
  taetigkeit: string | null
  gestartet_am: string
}

/** Einheitlicher Stundensatz je Tätigkeit. */
export interface Stundensatz {
  schluessel: string
  bezeichnung: string
  satz: number
  sortierung: number
}

/** Deadline im Kalender. */
export interface Termin {
  id: string
  titel: string
  datum: string
  projekt_id: string | null
  beschreibung: string | null
  erledigt: boolean
  erstellt_von: string | null
  created_at: string
}

export type NummernTyp = 'kunde' | 'rechnung' | 'angebot'

/** Feste Anzeigereihenfolge – ohne sie bestimmt die Datenbank die Sortierung
 *  und geänderte Zeilen springen ans Ende. */
export const NUMMERN_REIHENFOLGE: NummernTyp[] = ['kunde', 'rechnung', 'angebot']

export interface Nummernkreis {
  typ: NummernTyp
  praefix: string
  mit_jahr: boolean
  reset_pro_jahr: boolean
  jahr: number
  zaehler: number
  stellen: number
}

export interface NummernLog {
  id: string
  typ: NummernTyp
  nummer: string
  erzeugt_von: string | null
  erzeugt_am: string
  notiz: string | null
}

/** Eigene Firmen- und Bankdaten – genau eine Zeile, Kennung immer 1. */
export interface Firma {
  id: number
  empfaenger_name: string
  iban: string
  bic: string
  aktualisiert_am: string | null
}

/** Auswahlfarben für die Gesellschafter (Kalender, Auswertungen). */
export const FARBEN = [
  '#4f46e5', // Indigo
  '#0284c7', // Blau
  '#0891b2', // Türkis
  '#059669', // Grün
  '#4d7c0f', // Oliv
  '#ca8a04', // Gelb
  '#ea580c', // Orange
  '#dc2626', // Rot
  '#db2777', // Pink
  '#7c3aed', // Violett
] as const

export const STANDARD_FARBE = FARBEN[0]

/** Eigene Coding-Session; per Row Level Security nur für die Person selbst sichtbar. */
export interface CodingSession {
  id: string
  nutzer_id: string
  datum: string
  dauer_minuten: number
  /** 1 bis 5 Sterne */
  bewertung: number
  kommentar: string | null
  projekt_id: string | null
  art: SessionArt
  /** Link zum Tutorial/Video (nur bei Theorie) */
  link: string | null
  created_at: string
}

/** praxis = selbst coden, theorie = Tutorials, Vorlesungen, Lesen */
export type SessionArt = 'praxis' | 'theorie'

/** Eigenes Projekt für Coding-Sessions, von Hand oder aus GitHub. */
export interface CodingProjekt {
  id: string
  nutzer_id: string
  name: string
  /** "besitzer/repo", wenn aus GitHub übernommen */
  github_repo: string | null
  archiviert: boolean
  created_at: string
}

/** Laufende Coding-Stoppuhr (höchstens eine pro Person). */
export interface CodingLaeuft {
  nutzer_id: string
  projekt_id: string | null
  art: SessionArt
  gestartet_am: string
}
