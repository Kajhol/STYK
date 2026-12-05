import { describe, expect, it } from 'vitest'
import { centroid, shortBuildingName } from './campusLabels.ts'

describe('shortBuildingName', () => {
  it.each([
    ['Wydział Automatyki, Elektroniki i Informatyki', 'AEiI'],
    ['Wydział Inżynierii Środowiska i Energetyki, budynek C', 'IŚiE'],
    ['Dom Studencki „Strzecha”', 'DS „Strzecha”'],
    ['Domy studenckie przy ul. Łużyckiej', 'Domy studenckie przy…'],
    ['Centrum Kultury Studenckiej „Mrowisko”', '„Mrowisko”'],
    ['Wydział Architektury', 'Wydział Architektury'],
    ['Hala Maszyn Cieplnych', 'Hala Maszyn Cieplnych'],
  ])('%s → %s', (name, short) => {
    expect(shortBuildingName(name)).toBe(short)
  })
})

describe('centroid', () => {
  it('środek kwadratu', () => {
    expect(centroid([[0, 0], [10, 0], [10, 10], [0, 10]])).toEqual([5, 5])
  })
})
