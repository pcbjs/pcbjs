// A complete orbit-camera pose, independent of the transient framing animations.
import type { PerspectiveCamera, Quaternion, Vector3 } from 'three'
import type { Orbit } from './orbit'

export interface CameraSnapshot {
  position: Vector3
  target: Vector3
  up: Vector3
  quaternion: Quaternion
  near: number
  far: number
  fov: number
  zoom: number
  fitRadius: number
}

export function snapshotCamera(camera: PerspectiveCamera, controls: Orbit, fitRadius: number): CameraSnapshot {
  return {
    position: camera.position.clone(),
    target: controls.target.clone(),
    up: camera.up.clone(),
    quaternion: camera.quaternion.clone(),
    near: camera.near,
    far: camera.far,
    fov: camera.fov,
    zoom: camera.zoom,
    fitRadius,
  }
}

export function restoreCamera(camera: PerspectiveCamera, controls: Orbit, pose: CameraSnapshot): number {
  controls.stop()
  controls.target.copy(pose.target)
  camera.position.copy(pose.position)
  camera.up.copy(pose.up)
  camera.near = pose.near
  camera.far = pose.far
  camera.fov = pose.fov
  camera.zoom = pose.zoom
  camera.quaternion.copy(pose.quaternion)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld(true)
  return pose.fitRadius
}
