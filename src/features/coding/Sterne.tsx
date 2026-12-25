import { Star } from 'lucide-react'

/** Fünf Sterne – mit onChange zum Anklicken, ohne nur zur Anzeige. */
export default function Sterne({
  wert,
  onChange,
}: {
  wert: number
  onChange?: (wert: number) => void
}) {
  if (!onChange) {
    return (
      <span className="sterne" aria-label={`${wert} von 5 Sternen`} title={`${wert} von 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star
            key={n}
            size={15}
            fill="currentColor"
            className={n <= wert ? 'stern an' : 'stern'}
            aria-hidden
          />
        ))}
      </span>
    )
  }

  return (
    <div className="sterne gross" role="radiogroup" aria-label="Bewertung">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === wert}
          aria-label={`${n} von 5 Sternen`}
          className={n <= wert ? 'stern an' : 'stern'}
          onClick={() => onChange(n)}
        >
          <Star size={28} fill="currentColor" aria-hidden />
        </button>
      ))}
    </div>
  )
}
