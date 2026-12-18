import type { PanelInfo } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { useEffect } from 'react'

// DSH 0.3.0-rc.4 PluginManagerPage always prepends Installed to contributed tabs.
// Scope the swap to the exact two neighbours in its SegmentedTabs. Leave the DOM and
// tab ids intact for the host and the sidebar landing preference. A new layout opts out.
const installed = 'button[role="tab"][id$="-installed"]'
const search = 'button[role="tab"][id$="-dsh-plugin-search"]'
const indicator = 'span[aria-hidden="true"]:first-child'
const strip = `[data-plugin-panel] [data-plugin-header-part="tabs"] [role="tablist"]:has(> ${indicator} + ${installed} + ${search})`
// A negative grid order would otherwise paint the label under the sliding background.
const css = `
${strip} { reading-flow: grid-rows; isolation: isolate; }
${strip} > ${search} { order: -1; z-index: 1; }
${strip}:has(> ${installed}[aria-selected="true"]) > ${indicator} { transform: translateX(100%) !important; }
${strip}:has(> ${search}[aria-selected="true"]) > ${indicator} { transform: translateX(0) !important; }
`

/** The native key handler indexes DOM order. Move focus and activate the same buttons in display order. */
function moveTab(event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  const current = event.target
  if (!(current instanceof HTMLButtonElement) || current.role !== 'tab') return
  const list = current.parentElement
  if (!list?.matches(strip)) return
  const [first, second, ...rest] = list.querySelectorAll<HTMLButtonElement>(':scope > button[role="tab"]')
  const ordered = [second, first, ...rest]
  const index = ordered.indexOf(current)
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? ordered.length - 1
    : (index + (event.key === 'ArrowLeft' ? -1 : 1) + ordered.length) % ordered.length
  event.preventDefault()
  event.stopPropagation()
  ordered[next].focus()
  ordered[next].click()
}

export function TabOrder({ usePanelInfo }: Pick<PropsRuntime<'shell.overlay'>, 'usePanelInfo'>) {
  const active = usePanelInfo((info: PanelInfo) => info.activePanelId === 'plugins')
  useEffect(() => {
    if (!active || !CSS.supports('selector(:has(*))')) return
    document.addEventListener('keydown', moveTab, true)
    return () => document.removeEventListener('keydown', moveTab, true)
  }, [active])
  return active ? <style>{css}</style> : null
}

/** Leave keyboard navigation on the tab strip until the user tabs into the field. */
export function focusSearchOnOpen(): boolean {
  return !globalThis.matchMedia?.('(pointer: coarse)').matches
    && !globalThis.document?.activeElement?.matches(`${search}:focus-visible`)
}
