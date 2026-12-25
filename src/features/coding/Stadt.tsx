import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import type { CodingLaeuft, CodingSession } from '../../lib/types'
import { ausIso, isoDatum } from '../../lib/datum'
import { formatDauer } from '../../lib/format'
import { baueStadt, type StadtTag, type WahrzeichenArt } from './stadt'

// Zeichenmaße. Ein Tag ist ein Grundstück, eine Woche ein Block: Die Wochen
// laufen waagerecht, die Wochentage schräg nach hinten (Sonntag vorn). Nur so
// kann die Stadt beliebig lang werden, ohne aus dem Bild zu wandern.
const BLOCK = 46
const TIEFE_X = 15
const TIEFE_Y = 20
const HOEHE = 414
const BODEN = HOEHE - 48
const BREIT = 34
const DX = 11
const DY = 14
const ETAGE = 11

const hoeheVon = (minuten: number) =>
  minuten > 0 ? 10 + Math.min(minuten, 300) * 0.5 : 0
const punktX = (woche: number, tag: number) => woche * BLOCK + (6 - tag) * TIEFE_X + 4
const punktY = (tag: number) => BODEN - (6 - tag) * TIEFE_Y - 3

/** Fester Zufall je Tag: Fenster und Bäume sollen nicht bei jedem Zeichnen springen. */
function wuerfel(text: string, n: number): number {
  let h = 2166136261 ^ n
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h ^= h >>> 13
  return ((Math.imul(h, 1274126177) ^ (h >>> 16)) >>> 0) % 100
}

const FARBEN = {
  praxis: {
    hell: ['#8f6cf0', '#6242bb', '#c3adff'],
    dunkel: ['#5f4a9c', '#443272', '#7c66b8'],
  },
  theorie: {
    hell: ['#2fb39a', '#1b7a6a', '#7deeda'],
    dunkel: ['#2f7270', '#215354', '#43938d'],
  },
}

/** Ein Quader: Vorderseite, rechte Seite, Dach. */
function Quader({
  x,
  y,
  h,
  farben,
  dach = true,
}: {
  x: number
  y: number
  h: number
  farben: string[]
  dach?: boolean
}) {
  const r = x + BREIT
  const o = y - h
  return (
    <>
      <path d={`M${x} ${y}V${o}H${r}V${y}z`} fill={farben[0]} />
      <path d={`M${r} ${y}l${DX} ${-DY}v${-h}l${-DX} ${DY}z`} fill={farben[1]} />
      {dach && (
        <path d={`M${x} ${o}l${DX} ${-DY}h${BREIT}l${-DX} ${DY}z`} fill={farben[2]} />
      )}
    </>
  )
}

function Haus({ tag, x, y }: { tag: StadtTag; x: number; y: number }) {
  const minuten = tag.praxis + tag.theorie
  const h = hoeheVon(minuten)
  const ton = tag.leuchtet ? 'hell' : 'dunkel'
  // Praxis unten, Theorie als eigene Stockwerke darüber.
  const hPraxis = (h * tag.praxis) / minuten
  let an = ''
  let aus = ''
  for (let e = 0; (e + 1) * ETAGE < h + 1; e++) {
    for (let s = 0; s < 3; s++) {
      const fenster = `M${x + 5 + s * 9} ${y - 8 - e * ETAGE}v-5h6v5z`
      if (tag.leuchtet && wuerfel(tag.datum, e * 3 + s) < 68) an += fenster
      else aus += fenster
    }
  }
  return (
    <>
      {tag.praxis > 0 && (
        <Quader x={x} y={y} h={hPraxis} farben={FARBEN.praxis[ton]} dach={!tag.theorie} />
      )}
      {tag.theorie > 0 && (
        <Quader x={x} y={y - hPraxis} h={h - hPraxis} farben={FARBEN.theorie[ton]} />
      )}
      <path d={aus} fill="#24143f" opacity={0.45} />
      <path d={an} fill="#ffe27a" />
    </>
  )
}

function Baum({ x, y }: { x: number; y: number }) {
  return (
    <>
      <path d={`M${x} ${y}v-9`} stroke="#6d5698" strokeWidth={2} />
      <circle cx={x} cy={y - 13} r={6.5} fill="#2c6a63" />
    </>
  )
}

/** Eine Woche. Bleibt beim Wandern unverändert, deshalb gemerkt. */
const Block = memo(function Block({
  woche,
  nr,
  reihe,
  onWahl,
}: {
  woche: StadtTag[]
  nr: number
  /** Position beim Hochwachsen */
  reihe: number
  onWahl: (tag: StadtTag) => void
}) {
  return (
    <>
      {woche.map((tag, d) => {
        const x = punktX(nr, d)
        const y = punktY(d)
        const bebaut = tag.praxis + tag.theorie > 0
        return (
          <g
            key={tag.datum}
            onPointerEnter={(e) => e.pointerType === 'mouse' && onWahl(tag)}
            onClick={() => onWahl(tag)}
          >
            <path
              d={`M${x - 1} ${y + 1}l${DX + 2} ${-DY - 2}h${BREIT + 2}l${-DX - 2} ${DY + 2}z`}
              className={
                tag.heute ? 'grund heute' : tag.zukunft ? 'grund bauland' : 'grund'
              }
            />
            {bebaut ? (
              <g className="haus" style={{ '--i': reihe } as CSSProperties}>
                <Haus tag={tag} x={x} y={y} />
              </g>
            ) : (
              !tag.zukunft &&
              !tag.heute &&
              wuerfel(tag.datum, 7) < 30 && (
                <Baum x={x + 12 + wuerfel(tag.datum, 9) / 6} y={y - 5} />
              )
            )}
          </g>
        )
      })}
    </>
  )
})

/** Das heutige Haus wächst mit, solange die Uhr läuft – samt Kran. */
function Baustelle({
  x,
  y,
  steht,
  neu,
}: {
  x: number
  y: number
  steht: number
  neu: number
}) {
  const unten = y - hoeheVon(steht)
  const h = Math.max(6, hoeheVon(steht + neu) - hoeheVon(steht))
  const oben = unten - h
  const r = x + BREIT
  const mx = x + BREIT / 2 + DX / 2
  const my = oben - DY / 2
  return (
    <g className="baustelle">
      <path
        d={`M${x} ${unten}V${oben}l${DX} ${-DY}h${BREIT}v${h}L${r} ${unten}zM${x} ${oben}H${r}V${unten}M${r} ${oben}l${DX} ${-DY}`}
        className="geruest"
      />
      <g className="kran" transform={`translate(${mx} ${my})`}>
        <path d="M0 0V-46M-34 -40H16M0 -50L-34 -40M0 -50L16 -40M0 -50V-46M12 -40v6" />
        <path d="M-26 -40v18m-3 0h6" className="haken" />
      </g>
    </g>
  )
}

const dreh = (n: number, winkel: number) =>
  Array.from({ length: n }, (_, i) => i * winkel)

/** Wahrzeichen, Fußpunkt bei 0/0. */
function Figur({ art }: { art: WahrzeichenArt }) {
  switch (art) {
    case 'wasserturm':
      return (
        <>
          <path
            d="M-17 0L-11 -96M17 0L11 -96M-15 -32L13 -64M15 -32L-13 -64"
            className="linie"
          />
          <path d="M-27 -92h54v-42h-54z" className="hell" />
          <path d="M-27 -120h54v7h-54z" className="akzent" />
          <path d="M-31 -134h62L0 -158z" className="mittel" />
        </>
      )
    case 'windrad':
      return (
        <>
          <path d="M-5 0h10L2 -134h-4z" className="hell" />
          <g transform="translate(0 -134)">
            <g className="dreht">
              {dreh(3, 120).map((w) => (
                <path
                  key={w}
                  d="M-3 0L-6 -14L0 -56L3 0z"
                  transform={`rotate(${w})`}
                  className="hell"
                />
              ))}
            </g>
            <circle r={5} className="akzent" />
          </g>
        </>
      )
    case 'riesenrad':
      return (
        <>
          <path d="M-34 0L0 -92L34 0" className="linie" />
          <g transform="translate(0 -92)">
            <g className="dreht langsam">
              <circle r={58} className="linie" />
              <circle r={50} className="linie duenn" />
              {dreh(5, 36).map((w) => (
                <path
                  key={w}
                  d="M0 -58V58"
                  transform={`rotate(${w})`}
                  className="linie duenn"
                />
              ))}
              {dreh(10, 36).map((w, i) => (
                <circle
                  key={w}
                  cy={-58}
                  r={7}
                  transform={`rotate(${w})`}
                  className={i % 2 ? 'akzent' : 'koralle'}
                />
              ))}
            </g>
            <circle r={6} className="hell" />
          </g>
        </>
      )
    case 'funkturm':
      return (
        <>
          <path d="M-8 0h16L3 -134h-6z" className="hell" />
          <path d="M-20 -122h40l-8 18h-24z" className="mittel" />
          <path d="M-20 -128h40v6h-40z" className="akzent" />
          <path d="M0 -134V-182" className="linie" />
          <circle cy={-184} r={4} className="koralle" />
        </>
      )
    case 'sternwarte':
      return (
        <>
          <path d="M-34 0V-82H34V0z" className="hell" />
          <path d="M4 -106L40 -142" className="linie dick" />
          <path d="M-38 -82a38 38 0 0 1 76 0z" className="mittel" />
          <path d="M-38 -86h76v7h-76z" className="akzent" />
        </>
      )
    case 'ballon':
      return (
        <>
          <path d="M0 0L0 -82M-6 -90L-20 -118M6 -90L20 -118" className="linie duenn" />
          <path d="M-7 -92h14v11h-14z" className="akzent" />
          <path d="M-24 -116a38 38 0 1 1 48 0z" className="koralle" />
          <path d="M-9 -116c-9 -26 -7 -50 9 -67c16 17 18 41 9 67z" className="hell" />
        </>
      )
  }
}

function tagText(tag: StadtTag, live: number): string {
  const datum = ausIso(tag.datum).toLocaleDateString('de-DE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const minuten = tag.praxis + tag.theorie + live
  if (tag.zukunft) return `${datum}: Bauland`
  if (minuten === 0)
    return `${datum}: ${tag.heute ? 'wartet auf dich' : 'freies Grundstück'}`
  const art =
    tag.praxis && tag.theorie
      ? `, davon ${formatDauer(tag.theorie)} Theorie`
      : live
        ? ''
        : tag.theorie
          ? ' Theorie'
          : ' Praxis'
  return `${datum}: ${formatDauer(minuten)}${art}`
}

/** Lebt die laufende Uhr minutengenau mit, ohne die ganze Seite neu zu zeichnen. */
function useLaufendeMinuten(laeuft: CodingLaeuft | null): number {
  const [, takt] = useState(0)
  useEffect(() => {
    if (!laeuft) return
    const i = window.setInterval(() => takt((n) => n + 1), 15000)
    return () => window.clearInterval(i)
  }, [laeuft])
  if (!laeuft) return 0
  return Math.max(1, Math.round((Date.now() - Date.parse(laeuft.gestartet_am)) / 60000))
}

/**
 * Die eigene Stadt: von der ersten Session bis heute, dahinter Bauland.
 * Gezeichnet wird nur der sichtbare Ausschnitt, damit sie auch nach Jahren
 * flüssig bleibt.
 */
export default function Stadt({
  sessions,
  serie,
  laeuft,
}: {
  sessions: CodingSession[]
  serie: number
  laeuft: CodingLaeuft | null
}) {
  const fenster = useRef<HTMLDivElement>(null)
  const [breite, setBreite] = useState(0)
  const [links, setLinks] = useState(0)
  const [gewaehlt, setGewaehlt] = useState<StadtTag | null>(null)
  const [waechst, setWaechst] = useState(true)
  const live = useLaufendeMinuten(laeuft)
  const heuteIso = isoDatum(new Date())

  const massstab = breite > 0 && breite < 700 ? 0.86 : 1
  const block = BLOCK * massstab
  /** Heute steht nicht ganz am Rand: Rechts sieht man, wohin es weitergeht. */
  const heutePlatz = breite < 700 ? 0.6 : 0.68
  const mindestWochen = Math.ceil((breite * heutePlatz) / block)
  const baulandWochen = Math.ceil((breite * (1 - heutePlatz)) / block) + 3

  const stadt = useMemo(
    () => baueStadt(sessions, ausIso(heuteIso), serie, mindestWochen, baulandWochen),
    [sessions, heuteIso, serie, mindestWochen, baulandWochen],
  )
  const gesamtBreite = (stadt.wochen.length * BLOCK + 7 * TIEFE_X) * massstab

  useLayoutEffect(() => {
    const el = fenster.current
    if (!el) return
    const messen = () => setBreite(el.clientWidth)
    messen()
    const beobachter = new ResizeObserver(messen)
    beobachter.observe(el)
    return () => beobachter.disconnect()
  }, [])

  const heuteLinks = Math.max(0, (stadt.heuteWoche + 1) * block - breite * heutePlatz)
  useLayoutEffect(() => {
    if (!fenster.current || !breite) return
    fenster.current.scrollLeft = heuteLinks
    setLinks(heuteLinks)
  }, [heuteLinks, breite])

  useEffect(() => {
    const t = window.setTimeout(() => setWaechst(false), 1800)
    return () => window.clearTimeout(t)
  }, [])

  // Sichtbarer Ausschnitt in Vierergruppen, damit nicht jedes Pixel neu zeichnet.
  const von = Math.max(0, Math.floor((links / block - 5) / 4) * 4)
  const bis = Math.min(
    stadt.wochen.length,
    Math.ceil(((links + breite) / block + 3) / 4) * 4,
  )
  const versatz = von * BLOCK
  const bildBreite = (bis - von) * BLOCK + 7 * TIEFE_X

  function wandern(ziel: number) {
    const ruhig = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    fenster.current?.scrollTo({ left: ziel, behavior: ruhig ? 'auto' : 'smooth' })
  }

  // Mit der Maus lässt sich die Stadt greifen und ziehen; Touch kann das selbst.
  const zug = useRef<{ x: number; links: number } | null>(null)
  function greifen(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    zug.current = { x: e.clientX, links: e.currentTarget.scrollLeft }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function ziehen(e: PointerEvent<HTMLDivElement>) {
    if (!zug.current) return
    e.currentTarget.scrollLeft = zug.current.links - (e.clientX - zug.current.x)
  }

  const waehlen = useCallback((tag: StadtTag) => setGewaehlt(tag), [])

  const bauTag = laeuft ? isoDatum(new Date(laeuft.gestartet_am)) : null
  const baustelle = useMemo(() => {
    if (!bauTag) return null
    for (let w = stadt.wochen.length - 1; w >= 0; w--) {
      const d = stadt.wochen[w].findIndex((t) => t.datum === bauTag)
      if (d >= 0) return { w, d, tag: stadt.wochen[w][d] }
    }
    return null
  }, [bauTag, stadt])

  const { naechstes } = stadt
  const rest = Math.max(1, naechstes.restMinuten - live)
  const anzahl = (n: number, eins: string, viele: string) =>
    `${n} ${n === 1 ? eins : viele}`
  const bestand = [
    anzahl(stadt.haeuser, 'Haus', 'Häuser'),
    ...(stadt.wahrzeichen.length ? [`${stadt.wahrzeichen.length} Wahrzeichen`] : []),
  ].join(' und ')
  const zeigeWeg = gesamtBreite > breite * 1.4 && stadt.heuteWoche > mindestWochen
  const auswahlLive = gewaehlt && gewaehlt.datum === bauTag ? live : 0

  return (
    <div className={laeuft ? 'stadt lebt' : 'stadt'}>
      <div
        ref={fenster}
        className="stadt-fenster"
        tabIndex={0}
        role="group"
        aria-label={`Deine Stadt: ${bestand}. Mit den Pfeiltasten entlangwandern.`}
        onScroll={(e) => setLinks(e.currentTarget.scrollLeft)}
        onPointerDown={greifen}
        onPointerMove={ziehen}
        onPointerUp={() => (zug.current = null)}
        onPointerCancel={() => (zug.current = null)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setGewaehlt(null)}
        style={{ height: HOEHE * massstab }}
      >
        <div style={{ width: gesamtBreite, height: '100%', position: 'relative' }}>
          {breite > 0 && (
            <svg
              aria-hidden
              className={waechst ? 'waechst' : undefined}
              style={{ position: 'absolute', left: versatz * massstab, top: 0 }}
              width={bildBreite * massstab}
              height={HOEHE * massstab}
              viewBox={`${versatz} 0 ${bildBreite} ${HOEHE}`}
            >
              <rect
                x={versatz}
                y={BODEN - 7 * TIEFE_Y - 8}
                width={bildBreite}
                height={7 * TIEFE_Y + 14}
                className="boden"
              />

              {[...stadt.wahrzeichen, naechstes].map((z) => {
                if (z.woche < von - 3 || z.woche > bis + 3) return null
                const plan = z === naechstes
                return (
                  <g
                    key={z.stunden}
                    className={plan ? 'wahrzeichen bauplan' : 'wahrzeichen'}
                    transform={`translate(${punktX(z.woche, -1) + 24} ${punktY(-1) + 4})`}
                  >
                    <title>{`${z.name}, ${z.stunden} Stunden`}</title>
                    <Figur art={z.art} />
                  </g>
                )
              })}

              {stadt.wochen.slice(von, bis).map((woche, i) => (
                <Block
                  key={woche[0].datum}
                  woche={woche}
                  nr={von + i}
                  reihe={Math.max(0, von + i - (stadt.heuteWoche - 22))}
                  onWahl={waehlen}
                />
              ))}

              {baustelle && (
                <Baustelle
                  x={punktX(baustelle.w, baustelle.d)}
                  y={punktY(baustelle.d)}
                  steht={baustelle.tag.praxis + baustelle.tag.theorie}
                  neu={live}
                />
              )}

              {stadt.viertel.map((v) => (
                <text
                  key={v.woche}
                  x={punktX(v.woche, 6)}
                  y={BODEN + 23}
                  className="viertel"
                >
                  {v.name}
                </text>
              ))}
              <g
                transform={`translate(${punktX(stadt.heuteWoche, 6) + BREIT / 2} ${BODEN})`}
              >
                <path d="M0 5l5 7h-10z" fill="#ffd23d" />
                <text y={42} textAnchor="middle" className="stadt-heute">
                  Heute
                </text>
              </g>
            </svg>
          )}
        </div>
      </div>

      <div className="stadt-leiste">
        <p aria-live="polite">
          {gewaehlt ? (
            tagText(gewaehlt, auswahlLive)
          ) : (
            <>
              Noch <strong>{formatDauer(rest)}</strong> bis {naechstes.dativ}
            </>
          )}
        </p>
        {stadt.haeuser > 0 && <span className="stadt-bestand">{bestand}</span>}
        {zeigeWeg && (
          <span className="stadt-weg">
            <button type="button" className="link-knopf" onClick={() => wandern(0)}>
              Zum ersten Haus
            </button>
            <button
              type="button"
              className="link-knopf"
              onClick={() => wandern(heuteLinks)}
            >
              Zu heute
            </button>
          </span>
        )}
      </div>
    </div>
  )
}
