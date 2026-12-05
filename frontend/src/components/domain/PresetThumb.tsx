import type { Mode } from '../../api/types.ts'
import { presetImage } from './presetArt.ts'
import './PresetThumb.css'

/** Mały kafel czynności: odcień trybu i zdjęcie przedmiotu (albo znak trybu, gdy czynność jest własna). */
export function PresetThumb({ tag, mode, size = 'md' }: { tag?: string; mode: Mode; size?: 'md' | 'lg' }) {
  const src = presetImage(tag)
  return (
    <span className={`thumb thumb--${size} thumb--${mode.toLowerCase()} ${src ? `tint--${tag}` : ''}`} aria-hidden="true">
      {src ? <img src={src} alt="" className="thumb__img" decoding="async" /> : <span className="thumb__line" />}
    </span>
  )
}
