import type { Mode, PresetId } from '../../api/types.ts'
import { PRESET_IMAGE, presetImage } from './presetArt.ts'
import './PresetThumb.css'

/**
 * Mały kafel czynności: odcień trybu i zdjęcie przedmiotu. Zdjęcie tylko wtedy, gdy czynność ma znany preset;
 * potrzeba bez pasującego planu dostaje neutralny znak (nie zgadujemy zdjęcia).
 */
export function PresetThumb({ tag, mode, size = 'md' }: { tag?: string; mode?: Mode; size?: 'sm' | 'md' | 'lg' }) {
  const src = presetImage(tag)
  const tone = mode ? `thumb--${mode.toLowerCase()}` : 'thumb--need'
  return (
    <span className={`thumb thumb--${size} ${tone} ${src ? `tint--${tag}` : ''}`} aria-hidden="true">
      {src ? <img src={src} alt="" className="thumb__img" decoding="async" /> : <span className={mode ? 'thumb__line' : 'thumb__ring'} />}
    </span>
  )
}

/** Dwa kafle zachodzące na siebie, jak koła w znaku STYK: plan jednej osoby i potrzeba drugiej. Dekoracja stanów pustych. */
export function PresetPair({ a, b }: { a: PresetId; b: PresetId }) {
  return (
    <span className="pair" aria-hidden="true">
      <span className={`pair__tile tint--${a}`}>
        <img src={PRESET_IMAGE[a]} alt="" decoding="async" />
      </span>
      <span className={`pair__tile tint--${b}`}>
        <img src={PRESET_IMAGE[b]} alt="" decoding="async" />
      </span>
    </span>
  )
}
