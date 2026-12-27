<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, toRaw, watch } from 'vue'
import type { SiteFinding } from '@pcbjs/core/site-data'
import { usePane, type BoardInput } from './board'
import { BROKEN_ICON, labelOf } from './finding-marks'
import type { HoverTarget } from './sync'
import { failedLeg, findingTitle, pillOf, useFindings, useTargets } from './use/findings'
import { mm } from './format'
import { checksPending } from './variants'

const props = defineProps<{
  board?: BoardInput
  /** the checks listed; by default the one the viewer's tab shows */
  kinds?: ('drc' | 'erc')[]
  /** the finding in focus, by id */
  focus?: string | null
}>()
const emit = defineEmits<{ 'update:focus': [string | null] }>()
const ctx = usePane(props.board, ['meta', 'findings'])
const { board: store, pane } = ctx
const board = computed(() => store.site)
const pending = computed(() => !!board.value && checksPending(board.value))
const panel = ref<HTMLElement>()
const { multi, stripRows, targetHref, onTargetLink } = useTargets(ctx)
const { gotoFinding, gotoDrc, blockersOf, gotoBlocker } = useFindings(ctx)
const lists = computed(() => {
  const kinds = props.kinds ?? [pane.tab === 'erc' ? 'erc' : 'drc']
  return kinds.map(kind => {
    const groups = new Map<string, SiteFinding[]>()
    for (const d of board.value?.[kind] ?? []) {
      const rows = groups.get(d.rule)
      if (rows) rows.push(d)
      else groups.set(d.rule, [d])
    }
    return {
      kind,
      groups: [...groups]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([rule, findings]) => ({
          rule,
          rows: findings.map(finding => {
            const leg = failedLeg(finding)
            return { finding, leg, blockers: leg ? blockersOf(finding) : [], label: labelOf(finding) }
          }),
        })),
    }
  })
})
const hovered = computed(() => new Set([...(store.hover.item?.refs ?? []), ...(store.remote?.board === store.name ? (store.remote.hover?.refs ?? []) : [])]))
let lastHover: HoverTarget | null = null
function hover(id: string) {
  if (!id || (lastHover?.refs[0] === id && toRaw(store.hover.item) === lastHover)) return
  lastHover = { refs: [id], ids: [], net: null }
  store.hover.item = lastHover
}
function keyboardHover(event: FocusEvent, id: string) {
  if ((event.target as HTMLElement).matches(':focus-visible')) hover(id)
}
function clearHover(id?: string) {
  if (id && lastHover?.refs[0] !== id) return
  if (lastHover && toRaw(store.hover.item) === lastHover) store.hover.item = null
  lastHover = null
}
watch([board, () => pane.tab], () => clearHover())
onBeforeUnmount(() => clearHover())

watch(
  () => store.finding?.id ?? null,
  id => id !== (props.focus ?? null) && emit('update:focus', id),
)
watch(
  () => props.focus,
  id => {
    const b = board.value
    const d = id && b ? [...b.drc, ...b.erc].find(m => m.id === id) : null
    if (d && store.finding?.id !== id) gotoFinding(d)
  },
)
watch(
  [() => store.finding?.id, lists],
  async () => {
    await nextTick()
    const area = panel.value
    const row = area?.querySelector<HTMLElement>('.finding-entry.on')
    if (!area || !row) return
    const group = row.closest('details')
    if (group) group.open = true
    const bounds = area.getBoundingClientRect()
    const item = row.getBoundingClientRect()
    area.scrollTop += item.top < bounds.top ? item.top - bounds.top : item.bottom > bounds.bottom ? item.bottom - bounds.bottom : 0
  },
  { immediate: true },
)
</script>

<template>
  <div v-if="board" ref="panel" class="panel findings-panel">
    <div v-if="multi" class="target-strip" role="group" aria-label="Fab targets">
      <a v-for="t in stripRows" :key="t.name" :class="{ on: t.on }" :aria-current="t.on ? 'page' : undefined" :href="targetHref(t.name)" @click="onTargetLink($event, t.name)">
        <span class="dot" :class="t.state"></span><span class="name">{{ t.name }}</span
        ><span class="dim">{{ t.text }}</span>
      </a>
    </div>
    <div v-if="board.halted" class="empty" role="status">DRC / ERC incomplete: compilation halted.</div>
    <div v-else-if="pending" class="empty" role="status">DRC / ERC pending for the geometry shown.</div>
    <template v-else v-for="{ kind, groups } in lists" :key="kind">
      <h2 v-if="lists.length > 1">{{ kind.toUpperCase() }}</h2>
      <div v-if="!groups.length" class="empty">
        No findings<template v-if="kind === 'drc' && board.unconnected">, {{ board.unconnected }} unconnected</template>
      </div>
      <details v-for="{ rule, rows } in groups" :key="rule" class="finding-group" :class="{ hovered: rows.some(({ finding }) => hovered.has(finding.id)) }" open>
        <summary :title="rule">
          <svg class="chevron" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 4 4 4-4 4" /></svg>
          <span class="finding-rule">{{ rule }}</span>
          <span class="group-count">{{ rows.length }}</span>
        </summary>
        <ul>
          <li
            v-for="{ finding: d, leg, blockers, label } in rows"
            :key="d.id"
            class="finding-entry"
            :class="{ on: store.finding?.id === d.id, hovered: hovered.has(d.id), stale: store.stale.findings.has(d.id) }"
            @pointerenter="hover(d.id)"
            @pointerleave="clearHover(d.id)"
          >
            <button
              class="finding-action"
              :title="findingTitle(d)"
              :aria-label="[d.severity, d.rule, ...d.refs].join(', ')"
              :aria-current="store.finding?.id === d.id ? 'true' : undefined"
              @focus="keyboardHover($event, d.id)"
              @blur="clearHover(d.id)"
              @click="gotoFinding(d)"
            >
              <svg viewBox="0 0 16 16" class="severity" :class="pillOf(d.severity)" aria-hidden="true">
                <path v-if="d.severity === 'warning'" d="M8 2 1.5 13.5h13L8 2Zm0 4v3m0 2v.5" />
                <path v-else-if="d.severity === 'error'" d="M5.5 5.5l5 5m0-5-5 5M14 8a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z" />
                <path v-else d="M8 5v.5m0 2V11m6-3a6 6 0 1 1-12 0 6 6 0 0 1 12 0Z" />
              </svg>
              <svg v-if="label.broken" viewBox="0 0 12 12" class="broken-net" aria-hidden="true"><path :d="BROKEN_ICON" /></svg>
              <span class="finding-name">{{ leg?.net ?? (label.broken ? label.text : d.refs.join(', ') || d.rule) }}</span>
              <span v-if="leg?.leg" class="dim">{{ leg.leg }}</span>
              <span v-else-if="d.layer" class="dim">{{ d.layer }}</span>
              <span v-else-if="d.at" class="dim">{{ mm(d.at[0]) }}, {{ mm(d.at[1]) }} mm</span>
            </button>
            <template v-if="leg">
              <div class="finding-actions">
                <template v-for="(e, k) in leg.ends" :key="k">
                  <span v-if="k" class="dim">to</span>
                  <button class="link" title="Zoom to this end" @click="gotoDrc(e.at)">{{ mm(e.at[0]) }}, {{ mm(e.at[1]) }} {{ e.layer }}</button>
                </template>
              </div>
              <div v-if="blockers.length" class="finding-actions">
                <span class="dim">blocked by</span>
                <button
                  v-for="b in blockers"
                  :key="b.key"
                  class="pin"
                  :class="{ on: !!b.ref && store.activeRef === b.ref }"
                  :title="b.ref ? `Select ${b.ref}` : 'Zoom to it'"
                  @click="gotoBlocker(b)"
                >
                  {{ b.label }}
                </button>
              </div>
            </template>
          </li>
        </ul>
      </details>
    </template>
  </div>
</template>

<style scoped>
.findings-panel {
  padding: 4px 0;
  font-size: 12px;
}
.finding-group summary,
.finding-action {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-height: 24px;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.finding-group summary {
  list-style: none;
  padding: 2px 8px;
}
.finding-group summary::-webkit-details-marker {
  display: none;
}
.finding-group summary:hover,
.finding-group:not([open]).hovered summary,
.finding-entry.hovered,
.finding-entry:hover {
  background: var(--hover);
}
.finding-group summary:focus-visible,
.finding-action:focus-visible {
  outline: 1px solid var(--accent);
  outline-offset: -1px;
}
.finding-group ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.finding-rule,
.finding-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.finding-rule {
  font-weight: 600;
}
.group-count {
  color: var(--dim);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}
.finding-entry.on {
  background: var(--accent-bg);
  box-shadow: inset 2px 0 var(--accent);
}
.finding-entry.stale {
  opacity: 0.5;
}
.finding-action {
  border: 0;
  padding: 2px 8px 2px 24px;
}
.finding-action > .dim {
  flex-shrink: 0;
  font-size: 10px;
}
.finding-group svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.finding-group[open] .chevron {
  transform: rotate(90deg);
}
.severity.err {
  color: var(--err);
}
.severity.warn,
.broken-net {
  color: var(--warn);
}
.severity.info {
  color: var(--drc-info);
}
.finding-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 2px 5px;
  padding: 1px 8px 3px 44px;
  font-size: 11px;
}
.finding-actions .link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--accent);
}
.finding-actions .link:hover {
  text-decoration: underline;
}
</style>
