import { Matrix4, type PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three'

/** Presets face the board with Z up, or board north up when looking straight down or up. */
export function viewRotation(dir: Vector3) {
  const up = dir.x || dir.y ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)
  return new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(dir, new Vector3(), up))
}

export class Orbit {
  readonly target = new Vector3()
  private turn = new Vector2()
  private shift = new Vector3()
  private pivot?: Vector3
  private camera: PerspectiveCamera

  constructor(camera: PerspectiveCamera) {
    this.camera = camera
  }

  get radius() {
    return this.camera.position.distanceTo(this.target)
  }

  place(radius: number) {
    const { position, up, quaternion } = this.camera
    position.set(0, 0, radius).applyQuaternion(quaternion).add(this.target)
    up.set(0, 1, 0).applyQuaternion(quaternion)
  }

  rotate(dx: number, dy: number, pivot?: Vector3) {
    this.pivot = pivot
    this.turn.x -= dy
    this.turn.y -= dx
  }

  pan(dx: number, dy: number) {
    this.shift.add(new Vector3(-dx, dy, 0).applyQuaternion(this.camera.quaternion))
  }

  stop() {
    this.pivot = undefined
    this.turn.set(0, 0)
    this.shift.set(0, 0, 0)
  }

  /** Rotate about screen axes. The camera carries its own up vector through both poles. */
  step() {
    const angle = this.turn.length()
    if (!angle && !this.shift.lengthSq()) return false
    const radius = this.radius
    const amount = angle < 1e-5 && this.shift.length() < radius * 1e-5 ? 1 : 0.12
    if (angle) {
      const axis = new Vector3(this.turn.x, this.turn.y, 0).normalize().applyQuaternion(this.camera.quaternion)
      const rotation = new Quaternion().setFromAxisAngle(axis, angle * amount)
      // Turn the view centre with the camera so an off-centre hit stays at its starting pixel.
      if (this.pivot) this.target.sub(this.pivot).applyQuaternion(rotation).add(this.pivot)
      this.camera.quaternion.premultiply(rotation).normalize()
    }
    this.target.addScaledVector(this.shift, amount)
    this.place(radius)
    this.turn.multiplyScalar(1 - amount)
    this.shift.multiplyScalar(1 - amount)
    return true
  }
}
