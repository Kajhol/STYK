import type { ProjectCategory } from '../../api/types.ts'
import { PROJECT_IMAGE } from './projectArt.ts'
import './PresetThumb.css'

/** Kafel kategorii projektu: ten sam kształt co miniatury czynności, neutralny odcień (projekt to nie tryb Along/Together). */
export function ProjectThumb({ category, size = 'md' }: { category: ProjectCategory; size?: 'sm' | 'md' | 'lg' }) {
  return (
    <span className={`thumb thumb--${size} tint--${category}`} aria-hidden="true">
      <img src={PROJECT_IMAGE[category]} alt="" className="thumb__img" decoding="async" />
    </span>
  )
}
