import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Orbit, viewRotation } from '../src/scene/orbit.ts'
import { snapshotCamera, restoreCamera } from '../src/scene/camera-snapshot.ts'

const near = (a, b) => assert.ok(a.distanceTo(b) < 1e-10, `${a.toArray()} equals ${b.toArray()}`)
const settle = controls => {
  for (let i = 0; i < 200 && controls.step(); i++) {}
}

test('vertical orbit passes through both poles without flipping or moving its target', () => {
  const camera = new PerspectiveCamera()
  const controls = new Orbit(camera)
  const target = new Vector3(7, -4, 2)
  controls.target.copy(target)
  camera.quaternion.copy(viewRotation(new Vector3(0, -1, 0)))
  controls.place(10)
  for (const [y, z] of [
    [0, 1],
    [1, 0],
    [0, -1],
    [-1, 0],
  ]) {
    controls.rotate(0, Math.PI / 2)
    settle(controls)
    near(controls.target, target)
    near(camera.position, target.clone().add(new Vector3(0, y * 10, z * 10)))
    near(camera.up, new Vector3(0, z, -y))
  }
})

test('camera rollback restores a tilted orbit after successive fits and cancels pending movement', () => {
  const camera = new PerspectiveCamera(35, 1.6, 0.1, 5000)
  const controls = new Orbit(camera)
  controls.target.set(7, -4, 2)
  camera.quaternion.copy(viewRotation(new Vector3(0, 0, 1)))
  controls.place(90)
  const pivot = new Vector3(-8, 6, 5)
  const start = camera.worldToLocal(pivot.clone())
  controls.rotate(0.4, 0.7, pivot)
  controls.step()
  near(camera.worldToLocal(pivot.clone()), start)
  controls.rotate(-0.2, 0.3, pivot)
  settle(controls)
  near(camera.worldToLocal(pivot.clone()), start)
  const base = snapshotCamera(camera, controls, 43)
  const target = controls.target.clone()
  const original = camera.position.clone()
  // Finding A, then B, then a manual pan and orbit while still focused.
  for (const [x, y, z] of [
    [2, 4, 12],
    [18, -3, 20],
  ]) {
    controls.target.set(x, y, 0)
    camera.quaternion.copy(viewRotation(new Vector3(1, -2, 3)))
    controls.place(z)
  }
  camera.near = 0.01
  camera.far = 300
  camera.zoom = 2
  camera.fov = 50
  controls.rotate(0.4, -0.2)
  controls.pan(2, -1)
  controls.step()
  assert.equal(restoreCamera(camera, controls, base), 43)
  settle(controls)
  near(camera.position, original)
  near(controls.target, target)
  near(camera.up, base.up)
  assert.ok(1 - Math.abs(camera.quaternion.dot(base.quaternion)) < 1e-12)
  for (const key of ['near', 'far', 'zoom', 'fov']) assert.equal(camera[key], base[key])
})
