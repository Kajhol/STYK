import type { MapPoint } from '../../api/types.ts'

/**
 * Krótka nazwa budynku na mapę (pełna nazwa i adres są w podpowiedzi po najechaniu).
 * Z danych mapy, bez ręcznej listy: nazwa w cudzysłowie („Sezam”), skrót wydziału z wielkich liter
 * (Wydział Automatyki, Elektroniki i Informatyki → AEiI) albo nazwa do pierwszego przecinka.
 */
export function shortBuildingName(name: string): string {
  const quoted = name.match(/„[^”]+”/)?.[0]
  if (quoted) return /^Dom(y)? Studenck/i.test(name) ? `DS ${quoted}` : quoted
  if (/^Wydział /.test(name)) {
    // Bez „, budynek X” i przecinków: Automatyki, Elektroniki i Informatyki → A E i I
    const rest = name.replace(/^Wydział /, '').replace(/,\s*budynek.*$/i, '').replace(/,/g, '')
    const words = rest.split(/\s+/)
    const acr = words.map((w) => (w === 'i' ? 'i' : /^\p{Lu}/u.test(w) ? w[0] : '')).join('')
    return words.length >= 2 && acr.replace(/i/g, '').length >= 2 ? acr : `Wydział ${rest}`
  }
  const head = name.split(',')[0]
  if (head.length <= 26) return head
  // Długie nazwy cięte na granicy słowa
  const cut = head.slice(0, 24)
  return `${cut.slice(0, cut.lastIndexOf(' '))}…`
}

/** Środek ciężkości wielokąta (wzór na pole ze znakiem); dla zdegenerowanych średnia wierzchołków. */
export function centroid(poly: MapPoint[]): MapPoint {
  let a = 0
  let cx = 0
  let cy = 0
  for (let i = 0; i < poly.length; i++) {
    const [x0, y0] = poly[i]
    const [x1, y1] = poly[(i + 1) % poly.length]
    const f = x0 * y1 - x1 * y0
    a += f
    cx += (x0 + x1) * f
    cy += (y0 + y1) * f
  }
  if (Math.abs(a) < 1e-6) {
    const n = poly.length || 1
    return [poly.reduce((s, p) => s + p[0], 0) / n, poly.reduce((s, p) => s + p[1], 0) / n]
  }
  return [cx / (3 * a), cy / (3 * a)]
}
