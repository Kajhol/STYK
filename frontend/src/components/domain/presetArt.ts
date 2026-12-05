import type { PresetId } from '../../api/types.ts'
import gotowanie from '../../assets/presets/gotowanie.webp'
import ksero from '../../assets/presets/ksero.webp'
import nauka from '../../assets/presets/nauka.webp'
import szycie from '../../assets/presets/szycie.webp'
import wydzial from '../../assets/presets/wydzial.webp'
import zakupy from '../../assets/presets/zakupy.webp'

/** Zdjęcia przedmiotów do czynności (wygenerowane, bez ludzi i logotypów). Klucz = PresetId = Plan.actionTag. */
export const PRESET_IMAGE: Record<PresetId, string> = { ksero, zakupy, wydzial, szycie, gotowanie, nauka }

export function presetImage(tag: string | undefined): string | undefined {
  return tag && tag in PRESET_IMAGE ? PRESET_IMAGE[tag as PresetId] : undefined
}
