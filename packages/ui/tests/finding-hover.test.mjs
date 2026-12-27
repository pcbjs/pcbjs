import { test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'

registerHooks({
  resolve: (spec, ctx, next) => {
    try {
      return next(spec, ctx)
    } catch (error) {
      if (spec.startsWith('.') && !spec.endsWith('.ts')) return next(spec + '.ts', ctx)
      throw error
    }
  },
})
const { dotTitle } = await import('../src/finding-marks.ts')
const { findingTitle } = await import('../src/use/findings.ts')
const detail = 'length-match match group DATA spreads 38.884 mm, full diagnostic explanation'
const finding = { id: 'drc:clearance:test', rule: 'clearance', severity: 'error', message: detail, at: [2, 3], refs: ['R1', 'U2'] }

test('finding hover formatters expose the rule and retain no diagnostic message', () => {
  assert.equal(dotTitle(finding), 'clearance')
  assert.equal(findingTitle(finding), 'clearance')
})

test('assist overlays reduce diagnostics and router errors to concise finding types', async () => {
  const { fixture } = await import('./fixture-board.mjs')
  const { createViewer } = await import('../src/shell.ts')
  const { useAssist2d } = await import('../src/assist2d.ts')
  const { facetSet } = await import('@pcbjs/core/site-facets')
  const { nextTick } = await import('vue')
  const b = fixture()
  b.dev = { snapshot: 'finding-hover' }
  const store = createViewer({ boards: [facetSet(b)], single: true, path: '/', baseUrl: '/' }).board(b.name)
  store.edit.mode = { mode: 'rw', editor: true }
  store.edit.assist = {
    board: b.name,
    command: 'H',
    relative: false,
    ref: 'route:1',
    start: [10, 7],
    pad: null,
    layer: 'F.Cu',
    net: 'S1',
    side: 'F',
    grid: null,
    width: 0.2,
    typed: [],
    open: true,
  }
  store.edit.client = {
    begin: async () => ({ txn: 'concise', tools: [] }),
    update: async () => ({ files: [], notes: [], preview: { command: 'H', tracks: [], vias: [], findings: [`clearance: ${detail}`, detail], error: detail, ms: 0 } }),
    cancel: async () => null,
  }
  const assist = useAssist2d({ board: () => b, px: () => 0.05, store })
  assist.move({ shiftKey: false }, [13, 7])
  await nextTick()
  await new Promise(resolve => setTimeout(resolve, 0))
  assert.ok(assist.chip.value.includes('clearance'))
  assert.ok(assist.chip.value.includes('length-match'))
  assert.ok(assist.chip.value.includes('route-failed'))
  assert.ok(!assist.chip.value.join(' ').includes(detail))
  assist.leaveMode()
})
