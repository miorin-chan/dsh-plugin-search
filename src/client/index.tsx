import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-remote-access/client'
import type { BundleInfo, PluginInfo } from '@deepseek-ai/dsh-api-remotes/client'
import type {} from '@deepseek-ai/dsh-client-connection/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PluginTabProps } from '@deepseek-ai/dsh-client-ui-plugin-manager/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-plugin-manager/remote'
import type {} from '@deepseek-ai/dsh-plugin-manager/types'
import { Button, IconCloseFillRegular, IconSearchOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { LABELS } from './labels.js'
import { usePluginSwitches } from './plugin-switches.js'
import { registerPluginTab } from './plugin-tab.js'
import { ResultRow } from './results.js'
import { useReasonLabel } from './search-evidence.js'
import { builtInItems, createSearch, FILTERS, type Result, type SearchFilter } from '../lib/client/search.js'
import { CSS } from './styles.js'
import { useUninstall } from './uninstall.js'

const NS = 'dsh-plugin-search'
export const inject = ['locale', 'slots', 'remote', 'remote.pluginManager', 'pluginNavigation']

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    'dsh-plugin-search': keyof typeof LABELS.en
  }
}

type TabProps = PluginTabProps & Pick<PropsRuntime<'plugins.tab'>, 'useRemoteAccess'>
type Inventory = { status: 'loading' | 'error' }
  | { status: 'ready'; bundles: readonly BundleInfo[]; plugins: readonly PluginInfo[]; rowsFailed: boolean }

/** Leave keyboard navigation on the tab strip until the user tabs into the field. */
function focusSearchOnOpen(): boolean {
  return !globalThis.matchMedia?.('(pointer: coarse)').matches
    && !globalThis.document?.activeElement?.matches(`button[role="tab"][id$="-${NS}"]:focus-visible`)
}

async function readBundles(ctx: Context, canReadRows: boolean): Promise<Inventory> {
  const manager = ctx.remote.pluginManager
  // Missing optional runtime information should not prevent searching the manifest.
  const [bundles, rows] = await Promise.all([
    manager.listBundles({}),
    canReadRows ? manager.listPlugins().catch(() => undefined) : undefined,
  ])
  if (!bundles.ok) return { status: 'error' }
  const plugins = rows?.ok ? rows.value : []
  return { status: 'ready', bundles: bundles.value, plugins, rowsFailed: canReadRows && !rows?.ok }
}

function useInventory(ctx: Context, useRemoteAccess: TabProps['useRemoteAccess']) {
  const canRead = useRemoteAccess('pluginManager/listBundles')
  const canReadRows = useRemoteAccess('pluginManager/listPlugins')
  const [inventory, setInventory] = useState<Inventory>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const reload = useRef<() => Promise<void>>(undefined)
  useEffect(() => {
    setInventory({ status: 'loading' })
    if (!canRead) return
    let generation = 0
    const refresh = async () => {
      const request = ++generation
      const next = await readBundles(ctx, canReadRows).catch(() => ({ status: 'error' } as const))
      if (request === generation) setInventory(next)
    }
    const changed = ctx.remote.$on('plugin-manager/changed', refresh)
    const reset = ctx.on('connection/reset', refresh)
    reload.current = refresh
    void refresh()
    return () => {
      generation++
      reload.current = undefined
      changed()
      reset()
    }
  }, [ctx, canRead, canReadRows, attempt])
  return { canRead, inventory, refresh: () => reload.current?.(), retry: () => setAttempt(value => value + 1) }
}

export function apply(ctx: Context): void {
  ctx.effect(() => ctx.locale.register(NS, LABELS), `${NS}: labels`)
  const t = ctx.locale.bind(NS)
  const manager = ctx.locale.bind('pluginManager')
  const subscribeItems = (notify: () => void) => ctx.slots.subscribe('plugins.item', notify)
  const subscribeLocale = (notify: () => void) => ctx.locale.subscribe(notify)
  // Opening a native detail unmounts this tab. Keep search controls in memory for the return trip.
  let lastQuery = ''
  let lastFilter: SearchFilter = 'all'

  function SearchTab({ openPackage, useRemoteAccess }: TabProps) {
    const { canRead, inventory, refresh, retry } = useInventory(ctx, useRemoteAccess)
    const canSetBundles = useRemoteAccess('pluginManager/setBundleEnabled')
    const canSetPlugins = useRemoteAccess('pluginManager/setPluginEnabled')
    const version = useSyncExternalStore(subscribeItems, () => ctx.slots.getVersion('plugins.item'))
    const language = useSyncExternalStore(subscribeLocale, () => ctx.locale.getSnapshot().revision)
    const [query, setQuery] = useState(lastQuery)
    const [filter, setFilter] = useState<SearchFilter>(lastFilter)
    const field = useRef<HTMLInputElement>(null)
    const list = useRef<HTMLUListElement>(null)
    const listId = useId()
    const removal = useUninstall({
      manager: ctx.remote.pluginManager, t: manager, changedLabel: t('uninstallChanged'),
      canRemove: useRemoteAccess('pluginManager/removeBundle'), refresh,
    })
    const switches = usePluginSwitches({
      manager: ctx.remote.pluginManager, t: manager, enabledLabel: t('enabled'), deniedLabel: t('readOnly'),
      plugins: inventory.status === 'ready' ? inventory.plugins : [], canSetBundles, canSetPlugins,
      busy: inventory.status !== 'ready' || removal.busy, refresh,
    })
    const search = useMemo(() => {
      if (!canRead || inventory.status !== 'ready') return
      const items = ctx.slots.entries('plugins.item').flatMap(({ options: { id, label } }) =>
        id ? [{ id, label: (typeof label === 'function' ? label() : label) || id }] : [])
      const { bundles, plugins } = inventory
      return createSearch(bundles, builtInItems(items, bundles), ctx.locale.getSnapshot().active, plugins)
    }, [canRead, inventory, version, language])
    const { results, incomplete } = useMemo(
      () => search?.(query, filter) ?? { results: [], incomplete: false }, [search, query, filter],
    )
    const reasonLabel = useReasonLabel(ctx.locale.getSnapshot().active, t)
    const filtering = query.trim() !== '' || filter !== 'all'
    const hidden = filter === 'hidden'
    const canOpenFirst = !hidden && filtering && results.length > 0

    function select(value: SearchFilter) {
      lastFilter = value
      setFilter(value)
    }
    function change(value: string) {
      lastQuery = value
      setQuery(value)
    }
    function clear() {
      change('')
      field.current?.focus()
    }
    function open({ target }: Result) {
      if (target.kind === 'item') ctx.pluginNavigation.openItem(target.item.id)
      else if (target.kind === 'bundle') openPackage(target.bundle.name)
    }
    function onKey(event: KeyboardEvent<HTMLElement>, position: number) {
      if (event.nativeEvent.isComposing || event.keyCode === 229) return
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      if (event.key === 'Escape' && query) {
        event.preventDefault()
        event.stopPropagation()
        clear()
      } else if (event.key === 'Enter' && position === -1 && canOpenFirst) {
        event.preventDefault()
        open(results[0])
      } else if (!hidden && (event.key === 'ArrowDown' || (event.key === 'ArrowUp' && position >= 0))) {
        const next = position + (event.key === 'ArrowDown' ? 1 : -1)
        const button = list.current?.children[next]?.querySelector<HTMLButtonElement>('[data-plugin-search-result]')
        event.preventDefault()
        if (next === -1) field.current?.focus()
        else button?.focus()
      }
    }

    if (!canRead) return <p role="status">{t('denied')}</p>
    const retryRows = inventory.status === 'ready' && inventory.rowsFailed && (incomplete ||
      results.some(({ target, members }) => target.kind !== 'item' && target.state === 'enabled' && members.length > 0))
    const hint = hidden && results.length > 0 ? t('hiddenHint') : ''
    const warning = incomplete ? t('stateUnavailable') : retryRows ? manager('refreshError') : ''
    const status = inventory.status !== 'ready' ? manager(inventory.status)
      : results.length ? t('count', { count: String(results.length) })
      : incomplete ? ''
      : hidden ? t('noHiddenResults')
      : filter === 'local' ? t('noLocalResults')
      : filter !== 'all' ? t('noFilteredResults')
      : filtering ? t('empty') : manager('empty')
    return <section className="dsh-plugin-search" aria-label={t('tab')}>
      <style>{CSS}</style>
      {switches.notice}
      {removal.dialog}
      <div className="dps-field" role="search">
        <Input type="search" ref={field} autoFocus={focusSearchOnOpen()}
          icon={<IconSearchOutlineRegular size={14} />} className="dps-input" autoComplete="off" spellCheck={false}
          aria-label={t('placeholder')} placeholder={t('placeholder')} aria-controls={listId} value={query}
          onChange={event => change(event.currentTarget.value)} onKeyDown={event => onKey(event, -1)} />
        {query && <Button size="sm" className="dps-clear" aria-label={t('clear')} onClick={clear}
          icon={<IconCloseFillRegular size={16} />} />}
      </div>
      <div className="dps-meta">
        <div className="dsh-search-filters" role="group" aria-label={t('stateFilter')}>
          {FILTERS.map(value => <Button key={value} variant="ghost" size="sm" data-search-filter={value}
            aria-pressed={filter === value} onClick={() => select(value)}>{t(value)}</Button>)}
        </div>
        <span role="status" aria-atomic="true">{[status, hint, warning].filter(Boolean).join(' · ')}</span>
        {(inventory.status === 'error' || retryRows) && <Button size="sm" variant="outline" onClick={retry}>{manager('retry')}</Button>}
        {canOpenFirst && <span className="dps-key">{t('enter')}</span>}
      </div>
      <ul id={listId} ref={list} className="dps-list">
        {results.map((result, index) => {
          const { target } = result
          const key = target.kind === 'item' ? `item:${target.item.id}` : target.bundle.name
          return <ResultRow key={key} id={key} result={result} query={query} filter={filter} switches={switches} removal={removal} reasonLabel={reasonLabel} t={t} manager={manager}
            resolveText={text => ctx.locale.resolveText(text)} onOpen={() => open(result)} onKey={event => onKey(event, index)} />
        })}
      </ul>
    </section>
  }

  registerPluginTab(ctx, { id: NS, label: () => t('tab'), Panel: SearchTab })
}
