import type { FootprintMeta } from '@pcbjs/core/internal/footprint'
import type { FootprintProps, PcbNode } from '@pcbjs/core/internal/types'
import { readKicadMod, type ElementSpec, type KFootprint } from './footprint.js'
import { footprintDefinition, loadFootprint, type KicadFootprintOptions, type KicadPinNames } from './library.js'

/** A footprint read from KiCad: `defineFootprint(def.render, def.meta)` makes the factory. */
export interface FootprintDefinition {
  /** renders the <footprint> with every pad, graphic, text and keepout */
  render: (props: FootprintProps) => PcbNode
  /** pins in pad order, renamed by pinNames, the NC pads and the prefix */
  meta: FootprintMeta<string> & { pins: readonly string[]; nc: readonly string[] }
  /** the <footprint> props it sets: id, value, model, bom, pos, description and netTie */
  props: Record<string, unknown>
  /** the children as element specs, in pcbjs's frame */
  elements: ElementSpec[]
  kicad: KFootprint
}

/** Read a `.kicad_mod`, its text or a path, version 20240108 or newer and most older ones, into a footprint definition. */
export function readFootprint(source: string, o: KicadFootprintOptions & { pinNames?: KicadPinNames } = {}): FootprintDefinition {
  const fp = source.trimStart().startsWith('(') ? readKicadMod(source) : loadFootprint(source)
  return footprintDefinition(fp, o, o.pinNames)
}
