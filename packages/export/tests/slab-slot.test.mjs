// The board slab: a slot drill cuts a stadium of its width and length along its angle, a round drill a circle.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { barrelGeometry, flatten, packDrills, runJob, visibleRings } from '../dist/scene/geometry.js'

const outline = flatten([
  [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
  ],
])
/** The extent of the slab's vertices off its outline, in board mm, y down. */
function holeBox(drills) {
  const r = runJob({ kind: 'slab', key: 'k', outline, drills: packDrills(drills), depth: 1.6 })
  let x0 = Infinity,
    x1 = -Infinity,
    y0 = Infinity,
    y1 = -Infinity
  for (let i = 0; i < r.position.length; i += 3) {
    const x = r.position[i],
      y = -r.position[i + 1]
    if ([0, 10].some(v => Math.abs(x - v) < 1e-6 || Math.abs(y - v) < 1e-6)) continue
    x0 = Math.min(x0, x)
    x1 = Math.max(x1, x)
    y0 = Math.min(y0, y)
    y1 = Math.max(y1, y)
  }
  return [x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2]
}
const near = (a, b, msg) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.01, `${msg}: ${a} not ${b}`))
function topArea(mesh) {
  let area = 0
  const p = mesh.position
  for (let i = 0; i < p.length; i += 9) {
    if (mesh.normal[i + 2] < 0.5) continue
    area += Math.abs((p[i + 3] - p[i]) * (p[i + 7] - p[i + 1]) - (p[i + 6] - p[i]) * (p[i + 4] - p[i + 1])) / 2
  }
  return area
}

test('slab: a slot is a stadium of its length along its axis and its width across', () => {
  const reversed = flatten([
    [
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0],
    ],
  ])
  const plain = outline => runJob({ kind: 'slab', key: 'plain', outline, drills: packDrills([]), depth: 1.6 })
  near([topArea(plain(reversed)), topArea(plain(outline))], [100, 100], 'either profile direction fills the undrilled board')
  near(holeBox([{ x: 5, y: 4, d: 0.8, len: 2.2, a: 0 }]), [2.2, 0.8, 5, 4], 'along x')
  near(holeBox([{ x: 5, y: 4, d: 0.6, len: 1.7, a: 90 }]), [0.6, 1.7, 5, 4], 'along y')
  near(holeBox([{ x: 5, y: 5, d: 1 }]), [1, 1, 5, 5], 'round')
})

test('castellations cut both profile edges and keep only the finished land and open barrel', () => {
  const outline = [
    [
      [0, 1],
      [10, 1],
      [10, 19],
      [0, 19],
    ],
  ]
  const circle = y => Array.from({ length: 48 }, (_, i) => [5 + 0.4 * Math.cos((i * Math.PI) / 24), y + 0.4 * Math.sin((i * Math.PI) / 24)])
  for (const ring of [circle(1), circle(1).reverse()]) {
    const { position: p, normal: n } = barrelGeometry(ring, outline)
    for (let i = 0; i < p.length; i += 9) {
      const ax = p[i + 3] - p[i],
        ay = p[i + 4] - p[i + 1],
        az = p[i + 5] - p[i + 2]
      const bx = p[i + 6] - p[i],
        by = p[i + 7] - p[i + 1],
        bz = p[i + 8] - p[i + 2]
      assert.ok((ay * bz - az * by) * n[i] + (az * bx - ax * bz) * n[i + 1] > 0, 'barrel triangles face into the bore for either ring direction')
    }
  }
  for (const y of [1, 19]) {
    const { position } = barrelGeometry(circle(y), outline)
    const ys = Array.from(position)
      .filter((_, i) => i % 3 === 1)
      .map(v => -v)
    near([Math.min(...ys), Math.max(...ys)], y === 1 ? [1, 1.4] : [18.6, 19], 'half barrel')
    assert.ok(ys.every(v => v >= 1 - 1e-6 && v <= 19 + 1e-6))
    assert.ok(
      Array.from(position)
        .filter((_, i) => i % 3 === 0)
        .some(x => x < 4.61),
    )
    const land = [
      [
        [4.3, y - 1.3],
        [5.7, y - 1.3],
        [5.7, y + 1.3],
        [4.3, y + 1.3],
      ],
      circle(y).reverse(),
    ]
    assert.ok(
      visibleRings({ outline }, { castellated: true }, land)
        .flat()
        .every(([, py]) => py >= 1 && py <= 19),
    )
    assert.equal(visibleRings({ outline }, {}, land), land, 'ordinary invalid overhangs remain visible')
  }
  const slab = runJob({ kind: 'slab', key: 'edge-holes', outline: flatten(outline), drills: packDrills([1, 19].map(y => ({ x: 5, y, d: 0.8 }))), depth: 1 })
  assert.ok(Math.abs(topArea(slab) - (180 - Math.PI * 0.4 ** 2)) < 0.002, 'two half holes remove one bore area from the slab')
})
