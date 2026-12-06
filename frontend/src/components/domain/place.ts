/** Krótka nazwa miejsca do ciągu przystanków: część przed przecinkiem („DS „Strzecha”, wejście” → „DS „Strzecha””). */
export function shortPlace(label: string): string {
  return label.split(',')[0].trim()
}
