// Shared by independent bundles via tools/dsh-plugin-ts/sync-template.mts.
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { useLayoutEffect, useMemo, useState, useSyncExternalStore, type ComponentType } from 'react'

// DSH 0.3.0-rc.4, dsh-client-ui-layout's root slot and panel selector.
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'shell.overlay': { kind: 'list'; scope: 'root' }
  }
}
type PanelProps = { usePanelInfo: (select: (panel: { activePanelId: string | null }) => boolean) => boolean }

export const beforeInstalled: ReadonlyMap<string, number> = new Map([
  ['dsh-plugin-search', -1000],
  ['dsh-atlas-atlas', -900],
  ['dsh-atlas-dev', -800],
])

// PluginManagerPage prepends Installed. SegmentedTabs uses equal columns, an absolute
// indicator and DOM indices. Only adapt that exact structure, including the live ids.
const body = '[data-plugin-panel] [data-plugin-body]'
const header = `${body} [data-plugin-header-part="tabs"]`
const indicator = 'span[aria-hidden="true"]:first-child'
const button = 'button[role="tab"]'

/** Preserve the existing leading tabs only until the user chooses an order. */
export function defaultTabOrder(ids: string[]): string[] {
  const leading = ids.filter(id => beforeInstalled.has(id))
  return leading.length ? [...leading, ...ids.filter(id => !beforeInstalled.has(id))] : ids
}

type Arrange = (ids: string[]) => string[]

function layout(ids: string[], arrange: Arrange, hasAction: boolean) {
  if (ids.length < 2 || ids.some(id => !id) || new Set(ids).size !== ids.length) return
  const display = arrange(ids)
  // A trailing action needs a scroll viewport even when DSH owns the order and keys.
  const reorder = display !== ids
  if (!reorder && !hasAction) return
  if (display.length !== ids.length || new Set(display).size !== ids.length) return
  const positions = new Map(ids.map((id, i) => [id, i]))
  const indices = display.map(id => positions.get(id) ?? -1)
  if (indices.includes(-1)) return
  const buttons = ids.map(id => `${button}[id$="-${CSS.escape(id)}"]`)
  const children = `${indicator} + ${buttons.join(' + ')}:last-child`
  const wrapper = `${header}:has(> [role="tablist"] > ${children})`
  const strip = `${header} > [role="tablist"]:has(> ${children})`
  const rules = !reorder ? [] : indices.map((original, position) => {
    const tab = `${button}:nth-child(${original + 2})`
    return `${strip} > ${tab} { order: ${position}; }
      ${strip}:has(> ${tab}[aria-selected="true"]) > ${indicator} { transform: translateX(${position * 100}%) !important; }`
  })
  const css = `
    ${wrapper} { max-width: 100%; min-width: 0; overflow-x: auto; scrollbar-width: thin; }
    ${strip} { reading-flow: grid-rows; flex: none; width: max-content; }
    ${strip} > ${button} { white-space: nowrap; }
    @container (width < 600px) {
      ${strip} > ${button} { padding-inline: 4px; font-size: 13px; }
    }
    /* Each compact three-character label takes 3 × 13px plus 8px of padding. */
    @container (width < ${47 * ids.length + 4}px) {
      ${strip} > ${button} { padding-inline: 1.5px; font-size: 12px; }
    }
    ${rules.join('\n')}
  `
  return { strip, indices, css, reorder }
}

// Longer translations can overflow. Selecting a saved tab or returning from a
// detail does not focus its button. Move only the horizontal scroll position,
// and only when selection or available width changes, never on a user's swipe.
function keepSelectionVisible(strip: string, onViewport?: (node: HTMLElement | null) => void) {
  const page = document.querySelector(body)
  if (!page) return
  let list: HTMLElement | null | undefined
  function reveal() {
    const viewport = list?.parentElement
    if (!viewport || viewport.scrollWidth <= viewport.clientWidth) return
    const active = list?.querySelector(`${button}[aria-selected="true"]`)
    if (!active) return
    const bounds = viewport.getBoundingClientRect()
    const inset = parseFloat(getComputedStyle(viewport).scrollPaddingRight) || 0
    const rect = active.getBoundingClientRect()
    if (rect.left < bounds.left + 2 || rect.right > bounds.right - inset - 2) {
      viewport.scrollLeft += rect.x + rect.width / 2 - bounds.x - (bounds.width - inset) / 2
    }
  }
  const resize = new ResizeObserver(reveal)
  const selection = new MutationObserver(reveal)
  function connect() {
    const next = page?.querySelector<HTMLElement>(strip) ?? null
    if (next === list) return
    selection.disconnect()
    resize.disconnect()
    list = next
    onViewport?.(list?.parentElement ?? null)
    if (!list?.parentElement) return
    selection.observe(list, { subtree: true, attributeFilter: ['aria-selected'] })
    resize.observe(list)
    resize.observe(list.parentElement)
  }
  // PluginManagerPage removes and restores the header on detail navigation.
  const headerChanges = new MutationObserver(connect)
  headerChanges.observe(page, { childList: true })
  connect()
  return () => {
    headerChanges.disconnect()
    selection.disconnect()
    resize.disconnect()
  }
}

function moveTab(event: KeyboardEvent, { strip, indices }: NonNullable<ReturnType<typeof layout>>) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const current = event.target
  if (!(current instanceof HTMLButtonElement) || !current.matches(button)) return
  const list = current.parentElement
  if (!list?.matches(strip)) return
  const tabs = [...list.querySelectorAll<HTMLButtonElement>(`:scope > ${button}`)]
  const index = indices.indexOf(tabs.indexOf(current))
  if (index < 0) return
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? indices.length - 1
    : (index + (event.key === 'ArrowLeft' ? -1 : 1) + indices.length) % indices.length
  const target = tabs[indices[next]]
  if (!target) return
  event.preventDefault()
  event.stopPropagation()
  target.focus()
  target.click()
}

export function registerTabOrder(slots: SlotRegistry, priority: number, useArrange: () => Arrange = () => defaultTabOrder,
  Action?: ComponentType<{ viewport: HTMLElement }>) {
  const subscribe = (notify: () => void) => slots.subscribe('plugins.tab', notify)
  const version = () => slots.getVersion('plugins.tab')

  function Order() {
    const revision = useSyncExternalStore(subscribe, version)
    const [viewport, setViewport] = useState<HTMLElement | null>(null)
    const arrange = useArrange()
    const plan = useMemo(() => {
      const registered = slots.entries('plugins.tab').map(entry => entry.options.id ?? '')
      return layout(['installed', ...registered], arrange, !!Action)
    }, [revision, arrange])
    useLayoutEffect(() => {
      if (!plan) return
      const disconnect = keepSelectionVisible(plan.strip, Action && setViewport)
      if (!plan.reorder) return disconnect
      const onKey = (event: KeyboardEvent) => moveTab(event, plan)
      document.addEventListener('keydown', onKey, true)
      return () => {
        document.removeEventListener('keydown', onKey, true)
        disconnect?.()
      }
    }, [plan])
    if (!plan || (!plan.reorder && !viewport)) return null
    return <>
      <style>{plan.css}</style>
      {Action && viewport && <Action viewport={viewport} />}
    </>
  }

  function TabOrder({ usePanelInfo }: PanelProps) {
    const active = usePanelInfo(panel => panel.activePanelId === 'plugins')
    return active && globalThis.CSS?.supports('selector(:has(*))') ? <Order /> : null
  }

  // Distinct priorities in one list cell let DSH render only one adapter and
  // promote the next provider when any bundle is disabled or reloaded.
  return slots.inject('shell.overlay', () => slots.register({
    name: 'shell.overlay', id: 'miorin.plugin-tab-order', priority,
  }, TabOrder))
}
