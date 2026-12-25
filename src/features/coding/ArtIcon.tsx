import { BookOpen, Keyboard } from 'lucide-react'
import type { SessionArt } from '../../lib/types'

/** Symbol zu Praxis bzw. Theorie – überall dasselbe. */
export default function ArtIcon({
  art,
  groesse = 16,
}: {
  art: SessionArt
  groesse?: number
}) {
  const Icon = art === 'praxis' ? Keyboard : BookOpen
  return <Icon size={groesse} aria-hidden />
}
