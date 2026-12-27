import { sameFile } from '../dist/project/files.js'
// Board references through the cli, see docs/references.md: the referenced entry compiles in a child process, its result is
// kept per content hash of its module graph, a cycle is an error naming it, and the workspace server marks a scope stale when
// a board it references changes.
import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { referenceResolver, referenceStats, boardMeshDir } from '../dist/project/references.js'
import { serveSession } from '../dist/session/serve.js'
import { viewerClient } from './fixtures/viewer.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const roots = []
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true })
})

const board = (name, title, extra = '', kids = '') => `import PCB, { reference } from '@pcbjs/core'
import { PinHeader } from '@pcbjs/lib'
${extra}
const J1 = PinHeader(2)()
export default (
  <PCB name="${name}" title="${title}">
    <rect layer="Edge.Cuts" x={0} y={0} w={20} h={20} />
    <J1 at="5 5" />
    ${kids}
  </PCB>
)
`
function stack() {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'pcbjs-ref-')))
  roots.push(root)
  mkdirSync(join(root, 'node_modules'))
  symlinkSync(join(REPO, 'node_modules', '@pcbjs'), join(root, 'node_modules', '@pcbjs'), 'dir')
  const dirs = {}
  for (const n of ['a', 'b']) {
    const d = join(root, 'stack', n)
    mkdirSync(d, { recursive: true })
    writeFileSync(join(d, 'pcb.config.ts'), "import { defineConfig } from '@pcbjs/core'\nexport default defineConfig({ entries: ['pcb.tsx'], vite: { logLevel: 'silent' } })\n")
    dirs[n] = d
  }
  writeFileSync(join(dirs.a, 'pcb.tsx'), board('A', 'Alpha', '', "{reference('../b/pcb.tsx', { at: [0, 0, 10] })}"))
  writeFileSync(join(dirs.b, 'pcb.tsx'), board('B', 'Beta 1'))
  return { root, stack: join(root, 'stack'), a: dirs.a, b: dirs.b }
}
const memo = () => globalThis[Symbol.for('pcbjs.cli.references')]

test('references: a referenced entry compiles once per content of its graph, from the cache after that', () => {
  const s = stack()
  const r = referenceResolver(s.a, join(s.a, 'pcb.tsx'))
  const st = referenceStats(),
    spawned = st.spawned
  const one = r.resolve(join(s.b, 'pcb.tsx'))
  assert.equal(st.spawned, spawned + 1)
  assert.equal(one.name, 'B')
  assert.equal(one.title, 'Beta 1')
  assert.ok(one.files.some(f => sameFile(f, join(s.b, 'pcb.tsx'))) && one.files.some(f => sameFile(f, join(s.b, 'pcb.config.ts'))), one.files.join(' '))
  assert.ok(existsSync(join(boardMeshDir(s.a), `${one.mesh}.bin`)), 'the mesh is in the cache')
  assert.deepEqual(
    one.footprints.map(f => f.ref),
    ['J1'],
  )
  // the same process, then a new one with only the cache file: neither compiles again
  assert.equal(r.resolve(join(s.b, 'pcb.tsx')).hash, one.hash)
  memo().clear()
  assert.equal(r.resolve(join(s.b, 'pcb.tsx')).hash, one.hash)
  assert.equal(st.spawned, spawned + 1)
  // Source files still match, but a cache from an older model converter must rebuild.
  const cacheDir = join(s.a, '.pcbjs', 'cache', 'references')
  const cache = join(
    cacheDir,
    readdirSync(cacheDir).find(f => f.endsWith('.json')),
  )
  const old = JSON.parse(readFileSync(cache, 'utf8'))
  old.board.hash = 'legacy-converter-hash'
  writeFileSync(cache, JSON.stringify(old))
  memo().clear()
  assert.equal(r.resolve(join(s.b, 'pcb.tsx')).hash, one.hash)
  assert.equal(st.spawned, spawned + 2)
  // an edit of its graph compiles it again
  writeFileSync(join(s.b, 'pcb.tsx'), board('B', 'Beta 2'))
  const two = r.resolve(join(s.b, 'pcb.tsx'))
  assert.equal(st.spawned, spawned + 3)
  assert.equal(two.title, 'Beta 2')
  assert.notEqual(two.hash, one.hash)
})

test('references: a cycle across entries is an error naming it, found in the child that closes it', () => {
  const s = stack()
  writeFileSync(join(s.b, 'pcb.tsx'), board('B', 'Beta', '', "{reference('../a/pcb.tsx', { at: [0, 0, -10] })}"))
  const r = referenceResolver(s.a, join(s.a, 'pcb.tsx'))
  // the code and each member by entry and the reference() call that leads on
  assert.throws(
    () => r.resolve(join(s.b, 'pcb.tsx')),
    e =>
      e.name === 'CycleError' &&
      e.code === 'reference-cycle' &&
      e.members.map(m => m.ref).join() === 'a,b' &&
      /b[\\/]pcb\.tsx$/.test(e.members[1].src.file) &&
      /a reference cycle: a → b \(.*pcb\.tsx:\d+:\d+\) → a$/.test(e.message),
  )
  // an entry referencing itself
  assert.throws(
    () => r.resolve(join(s.a, 'pcb.tsx')),
    e => e.code === 'reference-cycle' && /a reference cycle: a → a$/.test(e.message),
  )
})

test('references: the workspace server marks a scope stale when a board it references changes, and recompiles it when shown', async () => {
  const s = stack()
  const nextEntry = join(s.b, 'next.tsx')
  writeFileSync(nextEntry, board('B', 'Beta 3').replace('w={20}', 'w={24}'))
  const log = console.log
  console.log = () => {}
  let server, workspace, stop
  try {
    ;({ server, workspace, stop } = await serveSession({ folders: [s.stack], port: 0, host: '127.0.0.1', log: () => {} }))
  } finally {
    console.log = log
  }
  server.config.logger.info = () => {}
  let viewer
  try {
    const { port } = server.httpServer.address()
    const base = `http://127.0.0.1:${port}`
    const scope = slug => workspace.scopes.find(x => x.slug === slug)
    const refTitle = () => scope('a').state?.slots[0].compiled?.[0].board.references?.[0].title
    const until = async (fn, what) => {
      for (let i = 0; i < 600 && !fn(); i++) await new Promise(r => setTimeout(r, 25))
      assert.ok(fn(), what)
    }
    await fetch(`${base}/__pcbjs/scope/a`)
    assert.equal(refTitle(), 'Beta 1')
    const { mesh } = scope('a').state.slots[0].compiled[0].board.references[0]
    const response = await fetch(`${base}/__pcbjs/model/boards/${mesh}`)
    assert.equal(response.status, 200)
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), readFileSync(join(boardMeshDir(s.a), `${mesh}.bin`)))
    assert.equal((await fetch(`${base}/__pcbjs/model/boards/${'0'.repeat(64)}`)).status, 404)
    assert.ok(
      scope('a').files.some(f => sameFile(f, join(s.b, 'pcb.tsx'))),
      "the referenced entry is in the scope's files",
    )
    await fetch(`${base}/__pcbjs/scope/b`)
    await new Promise(r => setTimeout(r, 50))
    writeFileSync(join(s.b, 'pcb.tsx'), board('B', 'Beta 2'))
    await until(() => scope('a').stale, 'the scope that references the edited board is stale')
    await fetch(`${base}/__pcbjs/scope/a`)
    await until(() => refTitle() === 'Beta 2', 'shown again, it recompiles with the new reference')
    assert.equal(scope('a').stale, false)

    viewer = await viewerClient(port, { board: 'A', scope: 'a', facets: ['meta', 'layers', 'shapes', 'model', 'findings'] })
    const from = viewer.got.length
    const a = join(s.a, 'pcb.tsx')
    writeFileSync(a, readFileSync(a, 'utf8').replace('../b/pcb.tsx', '../b/next.tsx'))
    const updated = await viewer.next('pcbjs:facet', { from, pred: f => f.facet === 'meta' && f.data.references?.[0].title === 'Beta 3' })
    assert.ok(updated, 'the observed 3D view streams the new reference')
    const nextMesh = updated.data.references[0].mesh
    assert.notEqual(nextMesh, mesh)
    assert.equal((await fetch(`${base}/__pcbjs/model/boards/${nextMesh}`)).status, 200)
    assert.ok(!('referenceMeshes' in updated), 'worker paths stay on the server')
    assert.equal(refTitle(), 'Beta 2', 'the partial compile leaves the full snapshot intact')
    await until(() => scope('a').files.some(f => sameFile(f, nextEntry)), 'a partial reference is watched')
    writeFileSync(nextEntry, board('B', 'Beta 4'))
    assert.ok(await viewer.next('pcbjs:facet', { from, pred: f => f.facet === 'meta' && f.data.references?.[0].title === 'Beta 4' }))
  } finally {
    viewer?.close()
    await stop('test')
  }
})
