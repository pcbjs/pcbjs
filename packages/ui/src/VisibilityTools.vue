<script setup lang="ts">
import { computed } from 'vue'
import type { PaneContext } from './context'
import { drcSummary, ercSummary } from './variants'

const props = withDefaults(defineProps<{ ctx: PaneContext; drc?: boolean; erc?: boolean; parts?: boolean }>(), {
  drc: true,
  erc: true,
  parts: true,
})
const checks = computed(() => {
  const board = props.ctx.board.site
  return [
    { kind: 'drc' as const, label: 'DRC', errors: board ? drcSummary(board).errors : 0 },
    { kind: 'erc' as const, label: 'ERC', errors: board ? (ercSummary(board)?.errors ?? 0) : 0 },
  ].filter(check => props[check.kind])
})
const title = (label: string, errors: number) => `${label} markers · ${errors} ${errors === 1 ? 'error' : 'errors'}`
</script>

<template>
  <button
    v-for="{ kind, label, errors } in checks"
    :key="kind"
    class="visibility-button"
    :class="{ on: ctx.prefs[kind] }"
    :aria-pressed="ctx.prefs[kind]"
    :aria-label="title(label, errors)"
    :title="title(label, errors)"
    @click="ctx.toggle(kind)"
  >
    {{ label }}<span v-if="errors" class="error-count" aria-hidden="true">{{ errors }}</span>
  </button>
  <button v-if="parts" class="visibility-button" :class="{ on: ctx.prefs.parts }" :aria-pressed="ctx.prefs.parts" aria-label="Parts" title="Parts" @click="ctx.toggle('parts')">
    Parts
  </button>
</template>

<style scoped>
button.visibility-button {
  position: relative;
  height: 24px;
  min-width: 32px;
  width: auto;
  padding: 0 5px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  color: var(--canvas-dim);
  font: 600 10px var(--sans, system-ui);
}
button.visibility-button:hover {
  background: var(--hover);
  color: var(--canvas-fg);
}
button.visibility-button.on {
  background: var(--accent-bg);
  color: var(--accent);
}
.view3d-buttons button.visibility-button {
  height: 26px;
  border-color: var(--line);
  background: var(--panel);
}
.view3d-buttons button.visibility-button:is(:hover, .on) {
  border-color: var(--accent);
}
.error-count {
  position: absolute;
  top: -5px;
  right: -4px;
  z-index: 1;
  min-width: 12px;
  padding: 0 2px;
  border-radius: 10px;
  background: var(--err);
  color: var(--bg);
  font: 600 9px/12px var(--sans, system-ui);
  font-variant-numeric: tabular-nums;
  text-align: center;
  pointer-events: none;
}
</style>
