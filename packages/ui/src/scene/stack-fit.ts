// the camera move that frames an explode toggle, tied to the separation spring so both land together
import type { Vector3 } from 'three'

export type Pose = { target: Vector3; r: number }

/** A fit that follows the separation from s0 to s1: at s1 the camera stands at `to`; a slider drag or a camera grab drops it. */
export class StackFit {
  private move: { from: Pose; to: Pose; s0: number; s1: number } | null = null
  get active() {
    return this.move !== null
  }
  /** False when the separation does not move, so there is nothing to follow. */
  start(from: Pose, to: Pose, s0: number, s1: number): boolean {
    if (s0 === s1) {
      this.move = null
      return false
    }
    this.move = { from, to, s0, s1 }
    return true
  }
  stop() {
    this.move = null
  }
  /** The pose at separation s; the move ends when s reaches its target. */
  at(s: number): Pose | null {
    const m = this.move
    if (!m) return null
    const k = (s - m.s0) / (m.s1 - m.s0)
    if (s === m.s1) this.move = null
    return { target: m.from.target.clone().lerp(m.to.target, k), r: m.from.r + (m.to.r - m.from.r) * k }
  }
}
