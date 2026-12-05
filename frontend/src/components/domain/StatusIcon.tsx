import type { AssignmentStatus } from '../../api/types.ts'

/** Ikona statusu obok słowa (status nigdy nie jest tylko kolorem). Dekoracja dla czytnika. */
const GLYPH: Record<AssignmentStatus, string> = {
  PROPOSED: '○',
  PARTIALLY_ACCEPTED: '◐',
  CONFIRMED: '●',
  COMPLETED: '✓',
  DECLINED: '×',
  CANCELLED: '×',
  EXPIRED: '⌛',
}

export function StatusIcon({ status }: { status: AssignmentStatus }) {
  return <span aria-hidden="true">{GLYPH[status]}</span>
}
